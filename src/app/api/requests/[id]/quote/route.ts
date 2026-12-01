import { NextResponse } from "next/server";
import { z } from "zod";
import { formatTimeShort, requireAuth } from "@/lib/api-helpers";
import { assertValidTransition } from "@/lib/state-machine";
import { mutateDb, withRequestLock } from "@/lib/store";

const SubmitInitialQuoteSchema = z.object({
  labourChargesInr: z.number().min(0).max(100000),
  materialChargesInr: z.number().min(0).max(100000),
  additionalChargesInr: z.number().min(0).max(100000).default(0),
  breakdownNotes: z.string().min(3).max(400),
  validHours: z.number().min(1).max(168).default(24),
});

const NegotiationActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("accept"),
    note: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal("reject"),
    note: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal("close"),
    note: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal("counter"),
    totalAmountInr: z.number().min(50).max(200000),
    note: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal("revise"),
    labourChargesInr: z.number().min(0).max(100000),
    materialChargesInr: z.number().min(0).max(100000),
    additionalChargesInr: z.number().min(0).max(100000).default(0),
    note: z.string().min(2).max(240),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["vendor"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const vendorId = auth.ctx.vendorProfile?.id;
  if (!vendorId) {
    return NextResponse.json({ error: "Vendor profile not found" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = SubmitInitialQuoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid repair quotation" },
        { status: 400 }
      );
    }

    const total =
      Math.round(parsed.data.labourChargesInr) +
      Math.round(parsed.data.materialChargesInr) +
      Math.round(parsed.data.additionalChargesInr);

    if (total < 50) {
      return NextResponse.json(
        { error: "Total quotation must be at least ₹50" },
        { status: 400 }
      );
    }

    const outcome = await withRequestLock(id, async () =>
      mutateDb(
        "QUOTE_SUBMITTED",
        (db) => {
          const req = db.requests.find((r) => r.id === id);
          if (!req) return { error: "Request not found", status: 404 as const };
          if (req.acceptedVendorId !== vendorId) {
            return {
              error: "Only the assigned vendor can submit a quotation",
              status: 403 as const,
            };
          }

          if (req.quote?.status === "APPROVED") {
            return {
              error: "A quotation is already approved and locked for this job",
              status: 409 as const,
            };
          }

          if (
            ![
              "ACCEPTED",
              "CONSULTATION",
              "HOME_VISIT_REQUESTED",
              "INSPECTION",
              "QUOTE_REJECTED",
            ].includes(req.status)
          ) {
            return {
              error: `Cannot submit initial quotation from status ${req.status}`,
              status: 409 as const,
            };
          }

          const nowMs = Date.now();
          const now = new Date(nowMs).toISOString();
          const validUntil = new Date(
            nowMs + parsed.data.validHours * 3600 * 1000
          ).toISOString();
          const timeLabel = formatTimeShort(now);
          const vendorName = auth.ctx.vendorProfile?.fullName || auth.ctx.user.name;

          if (req.status === "HOME_VISIT_REQUESTED") {
            assertValidTransition(req.status, "INSPECTION");
            req.status = "INSPECTION";
          }

          assertValidTransition(req.status, "QUOTE_PENDING");
          req.status = "QUOTE_PENDING";

          const round = (req.quote?.negotiationHistory.length ?? 0) + 1;
          const prevHistory = req.quote?.negotiationHistory ?? [];

          req.quote = {
            id: `quote-${req.id}-${nowMs}`,
            requestId: req.id,
            vendorId,
            labourChargesInr: Math.round(parsed.data.labourChargesInr),
            materialChargesInr: Math.round(parsed.data.materialChargesInr),
            additionalChargesInr: Math.round(parsed.data.additionalChargesInr),
            amountInr: total,
            breakdownNotes: parsed.data.breakdownNotes.trim(),
            validUntil,
            status: "PENDING",
            awaitingResponseFrom: "customer",
            negotiationHistory: [
              ...prevHistory,
              {
                id: `offer-${nowMs}`,
                round,
                offeredBy: "vendor",
                actorName: vendorName,
                action: "INITIAL_QUOTE",
                labourChargesInr: Math.round(parsed.data.labourChargesInr),
                materialChargesInr: Math.round(parsed.data.materialChargesInr),
                additionalChargesInr: Math.round(parsed.data.additionalChargesInr),
                totalAmountInr: total,
                note: parsed.data.breakdownNotes.trim(),
                createdAt: now,
              },
            ],
            createdAt: req.quote?.createdAt ?? now,
            updatedAt: now,
          };
          req.updatedAt = now;

          req.timeline.push({
            id: `log-${nowMs}`,
            requestId: req.id,
            actorRole: "vendor",
            actorName: vendorName,
            eventType: "QUOTE_PENDING",
            message: `${timeLabel} — ${vendorName} submitted quotation of ₹${total} (awaiting customer response).`,
            createdAt: now,
          });

          db.notifications.unshift({
            id: `notif-${nowMs}-${req.customerId}`,
            userId: req.customerId,
            title: "Repair Quotation Received",
            message: `${vendorName} quoted ₹${total} for "${req.title}". Accept, counter, or reject.`,
            requestId: req.id,
            read: false,
            createdAt: now,
          });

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
    const message = err instanceof Error ? err.message : "Failed to submit quotation";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["customer", "vendor"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const callerRole = auth.ctx.user.role as "customer" | "vendor";

  try {
    const body = await request.json();
    const parsed = NegotiationActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid negotiation action" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const outcome = await withRequestLock(id, async () =>
      mutateDb(
        "QUOTE_NEGOTIATION_UPDATED",
        (db) => {
          const req = db.requests.find((r) => r.id === id);
          if (!req) return { error: "Request not found", status: 404 as const };

          const isCustomerOwner =
            callerRole === "customer" && req.customerId === auth.ctx.user.id;
          const isAssignedVendor =
            callerRole === "vendor" &&
            auth.ctx.vendorProfile?.id === req.acceptedVendorId;

          if (!isCustomerOwner && !isAssignedVendor) {
            return { error: "Access denied", status: 403 as const };
          }

          if (!req.quote) {
            return { error: "No quotation exists on this request", status: 409 as const };
          }

          if (req.quote.status === "APPROVED") {
            return {
              error: "Quotation is already finalized and approved; price cannot be changed.",
              status: 409 as const,
            };
          }

          if (req.quote.status === "REJECTED" || req.quote.status === "CLOSED") {
            return {
              error: "This negotiation round has ended.",
              status: 409 as const,
            };
          }

          const nowMs = Date.now();
          const now = new Date(nowMs).toISOString();
          const timeLabel = formatTimeShort(now);
          const actorName =
            callerRole === "vendor"
              ? auth.ctx.vendorProfile?.fullName || auth.ctx.user.name
              : auth.ctx.user.name;
          const nextRound = req.quote.negotiationHistory.length + 1;

          // Strictly enforce single active turn at a time (except "close" or "reject")
          if (
            (data.action === "accept" ||
              data.action === "counter" ||
              data.action === "revise") &&
            req.quote.awaitingResponseFrom !== callerRole
          ) {
            return {
              error: `Waiting for ${req.quote.awaitingResponseFrom ?? "the other party"} to respond to the current offer.`,
              status: 409 as const,
            };
          }

          if (data.action === "accept") {
            assertValidTransition(req.status, "QUOTE_APPROVED");
            req.status = "QUOTE_APPROVED";
            req.quote.status = "APPROVED";
            req.quote.awaitingResponseFrom = null;
            req.quote.respondedAt = now;
            req.quote.updatedAt = now;
            req.quote.negotiationHistory.push({
              id: `offer-${nowMs}`,
              round: nextRound,
              offeredBy: callerRole,
              actorName,
              action: "ACCEPTED",
              labourChargesInr: req.quote.labourChargesInr,
              materialChargesInr: req.quote.materialChargesInr,
              additionalChargesInr: req.quote.additionalChargesInr,
              totalAmountInr: req.quote.amountInr,
              note: data.note?.trim() || `Accepted ₹${req.quote.amountInr}`,
              createdAt: now,
            });
            req.timeline.push({
              id: `log-${nowMs}`,
              requestId: req.id,
              actorRole: callerRole,
              actorName,
              eventType: "QUOTE_APPROVED",
              message: `${timeLabel} — ${actorName} accepted final quotation of ₹${req.quote.amountInr}.`,
              createdAt: now,
            });
          } else if (data.action === "reject" || data.action === "close") {
            assertValidTransition(req.status, "QUOTE_REJECTED");
            req.status = "QUOTE_REJECTED";
            req.quote.status = data.action === "close" ? "CLOSED" : "REJECTED";
            req.quote.awaitingResponseFrom = null;
            req.quote.respondedAt = now;
            req.quote.updatedAt = now;
            req.quote.negotiationHistory.push({
              id: `offer-${nowMs}`,
              round: nextRound,
              offeredBy: callerRole,
              actorName,
              action: data.action === "close" ? "CLOSED" : "REJECTED",
              labourChargesInr: req.quote.labourChargesInr,
              materialChargesInr: req.quote.materialChargesInr,
              additionalChargesInr: req.quote.additionalChargesInr,
              totalAmountInr: req.quote.amountInr,
              note:
                data.note?.trim() ||
                (data.action === "close" ? "Negotiation closed" : "Quote rejected"),
              createdAt: now,
            });
            req.timeline.push({
              id: `log-${nowMs}`,
              requestId: req.id,
              actorRole: callerRole,
              actorName,
              eventType: "QUOTE_REJECTED",
              message: `${timeLabel} — ${actorName} ${
                data.action === "close" ? "closed negotiation" : "rejected the quotation"
              }.`,
              createdAt: now,
            });
          } else if (data.action === "counter") {
            if (callerRole !== "customer") {
              return { error: "Only customer can send counter-offer", status: 403 as const };
            }
            const counterTotal = Math.round(data.totalAmountInr);
            assertValidTransition(req.status, "NEGOTIATING");
            req.status = "NEGOTIATING";
            req.quote.status = "NEGOTIATING";
            req.quote.amountInr = counterTotal;
            req.quote.awaitingResponseFrom = "vendor";
            req.quote.updatedAt = now;
            req.quote.negotiationHistory.push({
              id: `offer-${nowMs}`,
              round: nextRound,
              offeredBy: "customer",
              actorName,
              action: "COUNTER_OFFER",
              labourChargesInr: counterTotal,
              materialChargesInr: 0,
              additionalChargesInr: 0,
              totalAmountInr: counterTotal,
              note: data.note?.trim() || `Customer counter-offer: ₹${counterTotal}`,
              createdAt: now,
            });
            req.timeline.push({
              id: `log-${nowMs}`,
              requestId: req.id,
              actorRole: "customer",
              actorName,
              eventType: "COUNTER_OFFER",
              message: `${timeLabel} — Customer sent counter-offer of ₹${counterTotal}.`,
              createdAt: now,
            });
          } else if (data.action === "revise") {
            if (callerRole !== "vendor") {
              return { error: "Only vendor can send revised breakdown", status: 403 as const };
            }
            const revisedTotal =
              Math.round(data.labourChargesInr) +
              Math.round(data.materialChargesInr) +
              Math.round(data.additionalChargesInr);
            if (revisedTotal < 50) {
              return { error: "Revised total must be at least ₹50", status: 400 as const };
            }
            assertValidTransition(req.status, "NEGOTIATING");
            req.status = "NEGOTIATING";
            req.quote.status = "NEGOTIATING";
            req.quote.labourChargesInr = Math.round(data.labourChargesInr);
            req.quote.materialChargesInr = Math.round(data.materialChargesInr);
            req.quote.additionalChargesInr = Math.round(data.additionalChargesInr);
            req.quote.amountInr = revisedTotal;
            req.quote.breakdownNotes = data.note.trim();
            req.quote.awaitingResponseFrom = "customer";
            req.quote.updatedAt = now;
            req.quote.negotiationHistory.push({
              id: `offer-${nowMs}`,
              round: nextRound,
              offeredBy: "vendor",
              actorName,
              action: "REVISED_QUOTE",
              labourChargesInr: req.quote.labourChargesInr,
              materialChargesInr: req.quote.materialChargesInr,
              additionalChargesInr: req.quote.additionalChargesInr,
              totalAmountInr: revisedTotal,
              note: data.note.trim(),
              createdAt: now,
            });
            req.timeline.push({
              id: `log-${nowMs}`,
              requestId: req.id,
              actorRole: "vendor",
              actorName,
              eventType: "REVISED_QUOTE",
              message: `${timeLabel} — ${actorName} sent revised quotation of ₹${revisedTotal}.`,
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
    const message = err instanceof Error ? err.message : "Failed to update negotiation";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
