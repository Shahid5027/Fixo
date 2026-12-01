import { NextResponse } from "next/server";
import { z } from "zod";
import { formatTimeShort, requireAuth } from "@/lib/api-helpers";
import { assertValidTransition } from "@/lib/state-machine";
import { mutateDb, withRequestLock } from "@/lib/store";

const ConsultationActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("initiate") }),
  z.object({ action: z.literal("accept_call") }),
  z.object({
    action: z.literal("reject_call"),
    reason: z.string().max(160).optional(),
  }),
  z.object({
    action: z.literal("mark_missed"),
  }),
  z.object({
    action: z.literal("mark_connected"),
  }),
  z.object({
    action: z.literal("mark_failed"),
    reason: z.string().max(200),
  }),
  z.object({
    action: z.literal("signal"),
    type: z.enum(["offer", "answer", "ice-candidate", "hangup"]),
    payload: z.unknown(),
  }),
  z.object({
    action: z.literal("message"),
    text: z.string().min(1).max(600),
  }),
  z.object({
    action: z.literal("end_call"),
    outcome: z.enum(["REMOTE_ASSIST", "HOME_VISIT"]).optional(),
    durationSeconds: z.number().min(0).max(7200).default(0),
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["customer", "vendor"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { db, user, vendorProfile } = auth.ctx;
  const req = db.requests.find((r) => r.id === id);
  if (!req) return NextResponse.json({ error: "Request not found" }, { status: 404 });

  const isCustomer = user.role === "customer" && req.customerId === user.id;
  const isAssignedVendor =
    user.role === "vendor" && vendorProfile?.id === req.acceptedVendorId;

  if (!isCustomer && !isAssignedVendor) {
    return NextResponse.json({ error: "Not authorized for this consultation" }, { status: 403 });
  }

  return NextResponse.json({ consultation: req.consultation });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["customer", "vendor"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = ConsultationActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid consultation action" }, { status: 400 });
    }

    const data = parsed.data;
    const callerRole = auth.ctx.user.role as "customer" | "vendor";

    const outcome = await withRequestLock(id, async () =>
      mutateDb(
        data.action === "signal"
          ? "WEBRTC_SIGNAL"
          : data.action === "initiate"
            ? "CALL_RINGING"
            : "CONSULTATION_UPDATED",
        (db) => {
        const req = db.requests.find((r) => r.id === id);
        if (!req) return { error: "Request not found", status: 404 as const };

        const isCustomerOwner =
          callerRole === "customer" && req.customerId === auth.ctx.user.id;
        const isAssignedVendor =
          callerRole === "vendor" &&
          auth.ctx.vendorProfile?.id === req.acceptedVendorId;

        if (!isCustomerOwner && !isAssignedVendor) {
          return {
            error: "Only the customer and assigned vendor can access this consultation",
            status: 403 as const,
          };
        }

        if (!req.acceptedVendorId) {
          return {
            error: "A vendor must be assigned before starting a consultation",
            status: 409 as const,
          };
        }

        const nowMs = Date.now();
        const now = new Date(nowMs).toISOString();
        const timeLabel = formatTimeShort(now);

        if (data.action === "initiate") {
          if (req.status === "ACCEPTED") {
            assertValidTransition(req.status, "CONSULTATION");
            req.status = "CONSULTATION";
          }

          const existingMessages = req.consultation?.messages ?? [];
          req.consultation = {
            id: `cons-${req.id}`,
            requestId: req.id,
            callState: "RINGING",
            initiatorRole: callerRole,
            requestedAt: now,
            durationSeconds: 0,
            signals: [],
            messages: [
              ...existingMessages,
              {
                id: `msg-${nowMs}-sys`,
                senderRole: "system",
                senderName: "Fixo Call",
                text: `${auth.ctx.user.name} initiated a free WebRTC video consultation.`,
                createdAt: now,
              },
            ],
          };

          req.timeline.push({
            id: `log-${nowMs}`,
            requestId: req.id,
            actorRole: callerRole,
            actorName: auth.ctx.user.name,
            eventType: "CALL_REQUESTED",
            message: `${timeLabel} — Video consultation call requested (${callerRole}).`,
            createdAt: now,
          });

          const targetUserId =
            callerRole === "customer"
              ? db.vendorProfiles.find((v) => v.id === req.acceptedVendorId)?.userId
              : req.customerId;
          if (targetUserId) {
            db.notifications.unshift({
              id: `notif-${nowMs}-${targetUserId}`,
              userId: targetUserId,
              title: "Incoming Video Consultation",
              message: `${auth.ctx.user.name} is calling about "${req.title}"`,
              requestId: req.id,
              read: false,
              createdAt: now,
            });
          }

          req.updatedAt = now;
          return { request: req };
        }

        if (data.action === "accept_call") {
          if (!req.consultation) {
            return { error: "No active call request", status: 404 as const };
          }
          req.consultation.callState = "CONNECTING";
          req.consultation.acceptedAt = now;
          req.updatedAt = now;
          return { request: req };
        }

        if (data.action === "reject_call") {
          if (!req.consultation) {
            return { error: "No active call request", status: 404 as const };
          }
          req.consultation.callState = "REJECTED";
          req.consultation.endedAt = now;
          req.consultation.failureReason = data.reason || "Call declined";
          req.updatedAt = now;
          return { request: req };
        }

        if (data.action === "mark_missed") {
          if (req.consultation && req.consultation.callState === "RINGING") {
            req.consultation.callState = "MISSED";
            req.consultation.endedAt = now;
            req.updatedAt = now;
          }
          return { request: req };
        }

        if (data.action === "mark_connected") {
          if (req.consultation) {
            req.consultation.callState = "CONNECTED";
            req.consultation.connectedAt = req.consultation.connectedAt || now;
            req.updatedAt = now;
          }
          return { request: req };
        }

        if (data.action === "mark_failed") {
          if (req.consultation) {
            req.consultation.callState = "FAILED";
            req.consultation.failureReason = data.reason;
            req.consultation.endedAt = now;
            req.updatedAt = now;
          }
          return { request: req };
        }

        if (data.action === "signal") {
          if (!req.consultation) {
            return { error: "Consultation call not initialized", status: 404 as const };
          }
          const nextSeq = (req.consultation.signals.at(-1)?.seq ?? 0) + 1;
          req.consultation.signals.push({
            id: `sig-${nowMs}-${nextSeq}`,
            seq: nextSeq,
            senderRole: callerRole,
            senderUserId: auth.ctx.user.id,
            type: data.type,
            payload: data.payload,
            createdAt: now,
          });
          // Cap signal buffer cleanly to last 120 signals
          if (req.consultation.signals.length > 120) {
            req.consultation.signals = req.consultation.signals.slice(-120);
          }
          req.updatedAt = now;
          return { request: req };
        }

        if (data.action === "message") {
          if (!req.consultation) {
            req.consultation = {
              id: `cons-${req.id}`,
              requestId: req.id,
              callState: "ENDED",
              initiatorRole: callerRole,
              requestedAt: now,
              durationSeconds: 0,
              signals: [],
              messages: [],
            };
          }
          req.consultation.messages.push({
            id: `msg-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
            senderRole: callerRole,
            senderName:
              callerRole === "vendor"
                ? auth.ctx.vendorProfile?.fullName || auth.ctx.user.name
                : auth.ctx.user.name,
            text: data.text.trim(),
            createdAt: now,
          });
          req.updatedAt = now;
          return { request: req };
        }

        // action === "end_call"
        if (req.consultation) {
          req.consultation.callState = "ENDED";
          req.consultation.endedAt = now;
          req.consultation.durationSeconds = Math.max(
            req.consultation.durationSeconds,
            data.durationSeconds
          );
          if (data.outcome) {
            req.consultation.outcome = data.outcome;
          }
        }

        if (data.outcome === "HOME_VISIT") {
          if (req.status === "ACCEPTED" || req.status === "CONSULTATION") {
            assertValidTransition(req.status, "HOME_VISIT_REQUESTED");
            req.status = "HOME_VISIT_REQUESTED";
          }
          req.homeVisitRequested = true;
          req.timeline.push({
            id: `log-${nowMs}`,
            requestId: req.id,
            actorRole: callerRole,
            actorName: auth.ctx.user.name,
            eventType: "HOME_VISIT_REQUESTED",
            message: `${timeLabel} — Physical home visit requested.`,
            createdAt: now,
          });
        } else if (data.outcome === "REMOTE_ASSIST") {
          if (req.status === "ACCEPTED" || req.status === "CONSULTATION") {
            assertValidTransition(req.status, "IN_PROGRESS");
            req.status = "IN_PROGRESS";
          }
          req.timeline.push({
            id: `log-${nowMs}`,
            requestId: req.id,
            actorRole: callerRole,
            actorName: auth.ctx.user.name,
            eventType: "REMOTE_ASSIST_SELECTED",
            message: `${timeLabel} — Proceeding with remote assistance.`,
            createdAt: now,
          });
        }

        req.updatedAt = now;
        return { request: req };
      },
      id
    ));

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json(outcome);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Consultation update failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
