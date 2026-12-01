import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/api-helpers";
import { mutateDb } from "@/lib/store";

const AssistantUpdateSchema = z.object({
  toggleToolId: z.string().optional(),
  toggleMaterialId: z.string().optional(),
  addToolName: z.string().min(2).max(80).optional(),
  addMaterial: z
    .object({
      name: z.string().min(2).max(80),
      estimatedCostInr: z.number().min(0).max(50000),
    })
    .optional(),
  editTool: z
    .object({
      id: z.string(),
      name: z.string().min(2).max(80),
    })
    .optional(),
  editMaterial: z
    .object({
      id: z.string(),
      name: z.string().min(2).max(80),
      estimatedCostInr: z.number().min(0).max(50000),
    })
    .optional(),
});

export async function PATCH(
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
    const parsed = AssistantUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid assistant payload" }, { status: 400 });
    }

    const data = parsed.data;
    const outcome = await mutateDb("ASSISTANT_UPDATED", (db) => {
      const req = db.requests.find((r) => r.id === id);
      if (!req) return { error: "Request not found", status: 404 as const };
      if (req.acceptedVendorId !== vendorId) {
        return { error: "Only the assigned vendor can edit AI Repair Assistant", status: 403 as const };
      }
      if (!req.diagnosis) {
        return { error: "Diagnosis missing on request", status: 400 as const };
      }

      if (data.toggleToolId) {
        const tool = req.diagnosis.suggestedTools.find((t) => t.id === data.toggleToolId);
        if (tool) tool.available = !tool.available;
      }

      if (data.toggleMaterialId) {
        const mat = req.diagnosis.suggestedMaterials.find(
          (m) => m.id === data.toggleMaterialId
        );
        if (mat) mat.required = !mat.required;
      }

      if (data.addToolName) {
        req.diagnosis.suggestedTools.push({
          id: `tool-custom-${Date.now()}`,
          name: data.addToolName.trim(),
          available: true,
          isCustom: true,
        });
      }

      if (data.addMaterial) {
        req.diagnosis.suggestedMaterials.push({
          id: `mat-custom-${Date.now()}`,
          name: data.addMaterial.name.trim(),
          estimatedCostInr: Math.round(data.addMaterial.estimatedCostInr),
          required: true,
          isCustom: true,
        });
      }

      if (data.editTool) {
        const tool = req.diagnosis.suggestedTools.find((t) => t.id === data.editTool!.id);
        if (tool) tool.name = data.editTool.name.trim();
      }

      if (data.editMaterial) {
        const mat = req.diagnosis.suggestedMaterials.find(
          (m) => m.id === data.editMaterial!.id
        );
        if (mat) {
          mat.name = data.editMaterial.name.trim();
          mat.estimatedCostInr = Math.round(data.editMaterial.estimatedCostInr);
        }
      }

      req.updatedAt = new Date().toISOString();
      return { request: req };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json(outcome);
  } catch {
    return NextResponse.json({ error: "Failed to update repair assistant" }, { status: 400 });
  }
}
