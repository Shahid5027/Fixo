import { NextResponse } from "next/server";
import { z } from "zod";
import { runProblemDiagnosis } from "@/lib/ai-diagnosis";
import { requireAuth } from "@/lib/api-helpers";
import { SERVICE_CATEGORIES } from "@/lib/categories";
import { MediaPayloadSchema } from "@/lib/validation";
import { ServiceCategoryId } from "@/types/fixo";

const ValidCategories = SERVICE_CATEGORIES.map((c) => c.id) as [
  ServiceCategoryId,
  ...ServiceCategoryId[],
];

const DiagnoseSchema = z.object({
  description: z.string().min(4).max(1200),
  preferredCategory: z.enum(ValidCategories).optional(),
  media: z.array(MediaPayloadSchema).max(5).default([]),
});

export async function POST(request: Request) {
  const auth = await requireAuth(["customer", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = DiagnoseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid diagnosis payload" },
        { status: 400 }
      );
    }

    const tempReqId = `preview-${Date.now()}`;
    const diagnosis = await runProblemDiagnosis({
      requestId: tempReqId,
      description: parsed.data.description,
      preferredCategory: parsed.data.preferredCategory,
      media: parsed.data.media,
    });

    return NextResponse.json({ diagnosis });
  } catch {
    return NextResponse.json({ error: "Failed to run AI diagnosis" }, { status: 500 });
  }
}
