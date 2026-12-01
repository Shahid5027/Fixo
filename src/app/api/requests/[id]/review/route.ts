import { NextResponse } from "next/server";
import { z } from "zod";
import { formatTimeShort, requireAuth } from "@/lib/api-helpers";
import { mutateDb } from "@/lib/store";

const ReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(2).max(500),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["customer"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = ReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Provide rating (1-5) and comment" }, { status: 400 });
    }

    const outcome = await mutateDb("REVIEW_SUBMITTED", (db) => {
      const req = db.requests.find((r) => r.id === id);
      if (!req) return { error: "Request not found", status: 404 as const };
      if (req.customerId !== auth.ctx.user.id) {
        return { error: "Access denied", status: 403 as const };
      }
      if (req.status !== "COMPLETED") {
        return { error: "Only completed services can be rated", status: 409 as const };
      }
      if (req.review) {
        return { error: "Service already rated", status: 409 as const };
      }
      if (!req.acceptedVendorId) {
        return { error: "No vendor associated with request", status: 409 as const };
      }

      const now = new Date().toISOString();
      const timeLabel = formatTimeShort(now);
      req.review = {
        id: `rev-${req.id}`,
        requestId: req.id,
        customerId: auth.ctx.user.id,
        vendorId: req.acceptedVendorId,
        rating: parsed.data.rating,
        comment: parsed.data.comment.trim(),
        createdAt: now,
      };
      req.updatedAt = now;

      const vendor = db.vendorProfiles.find((v) => v.id === req.acceptedVendorId);
      if (vendor) {
        const totalScore = vendor.ratingAverage * vendor.ratingCount + parsed.data.rating;
        vendor.ratingCount += 1;
        vendor.ratingAverage = Math.round((totalScore / vendor.ratingCount) * 10) / 10;
      }

      req.timeline.push({
        id: `log-${Date.now()}`,
        requestId: req.id,
        actorRole: "customer",
        actorName: auth.ctx.user.name,
        eventType: "RATED",
        message: `${timeLabel} — Customer submitted a ${parsed.data.rating}/5 rating.`,
        createdAt: now,
      });

      return { request: req };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to submit review" }, { status: 400 });
  }
}
