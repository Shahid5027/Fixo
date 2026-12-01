"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckSquare,
  Cpu,
  Plus,
  ShieldAlert,
  Square,
  Wrench,
} from "lucide-react";
import { AIDiagnosis } from "@/types/fixo";

interface AIRepairAssistantProps {
  requestId: string;
  diagnosis: AIDiagnosis;
  onRefresh: () => Promise<void>;
}

export function AIRepairAssistant({
  requestId,
  diagnosis,
  onRefresh,
}: AIRepairAssistantProps) {
  const [newTool, setNewTool] = useState("");
  const [newMaterialName, setNewMaterialName] = useState("");
  const [newMaterialCost, setNewMaterialCost] = useState("100");
  const [busy, setBusy] = useState(false);

  async function patchAssistant(payload: Record<string, unknown>) {
    setBusy(true);
    try {
      await fetch(`/api/requests/${requestId}/assistant`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTool(e: React.FormEvent) {
    e.preventDefault();
    if (!newTool.trim()) return;
    await patchAssistant({ addToolName: newTool.trim() });
    setNewTool("");
  }

  async function handleAddMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!newMaterialName.trim()) return;
    await patchAssistant({
      addMaterial: {
        name: newMaterialName.trim(),
        estimatedCostInr: Number(newMaterialCost) || 0,
      },
    });
    setNewMaterialName("");
    setNewMaterialCost("100");
  }

  const totalMaterialEstimate = diagnosis.suggestedMaterials
    .filter((m) => m.required)
    .reduce((sum, m) => sum + m.estimatedCostInr, 0);

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-orange-400" />
          <h3 className="text-sm font-bold">AI Repair Assistant</h3>
        </div>
        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-200">
          Est. Materials: ₹{totalMaterialEstimate}
        </span>
      </div>

      <div className="p-4 space-y-4 text-xs">
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            AI-generated suggestions, not guaranteed diagnoses or instructions. Always verify electrical/mechanical safety on site.
          </span>
        </div>

        {/* Issue & Causes */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-bold text-slate-900">Detected Issue</p>
            <p className="mt-1 text-slate-700">{diagnosis.identifiedProblem}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-bold text-slate-900">Possible Causes</p>
            <ul className="mt-1 list-disc pl-4 text-slate-700 space-y-0.5">
              {diagnosis.possibleCauses.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Tools & Materials Checklist */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Tools */}
          <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                <Wrench className="h-3.5 w-3.5 text-orange-600" />
                Recommended Tools (mark available)
              </p>
              <span className="text-[11px] text-slate-500">
                {diagnosis.suggestedTools.filter((t) => t.available).length}/
                {diagnosis.suggestedTools.length} ready
              </span>
            </div>

            <div className="space-y-1.5">
              {diagnosis.suggestedTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void patchAssistant({ toggleToolId: tool.id })}
                  className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left hover:bg-white"
                >
                  <span
                    className={`flex items-center gap-2 font-medium ${
                      tool.available ? "text-emerald-800" : "text-slate-800"
                    }`}
                  >
                    {tool.available ? (
                      <CheckSquare className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400" />
                    )}
                    {tool.name}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {tool.available ? "Packed" : "Needed"}
                  </span>
                </button>
              ))}
            </div>

            <form onSubmit={handleAddTool} className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={newTool}
                onChange={(e) => setNewTool(e.target.value)}
                placeholder="Add custom tool..."
                className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !newTool.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </form>
          </div>

          {/* Materials */}
          <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-bold text-slate-900">
                Required Materials &amp; Spares
              </p>
              <span className="font-mono text-[11px] font-semibold text-slate-700">
                ₹{totalMaterialEstimate}
              </span>
            </div>

            <div className="space-y-1.5">
              {diagnosis.suggestedMaterials.map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void patchAssistant({ toggleMaterialId: mat.id })}
                  className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left hover:bg-white"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    {mat.required ? (
                      <CheckSquare className="h-4 w-4 text-orange-600" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400" />
                    )}
                    <span className={!mat.required ? "line-through text-slate-400" : ""}>
                      {mat.name}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-700">
                    ₹{mat.estimatedCostInr}
                  </span>
                </button>
              ))}
            </div>

            <form onSubmit={handleAddMaterial} className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={newMaterialName}
                onChange={(e) => setNewMaterialName(e.target.value)}
                placeholder="Custom material..."
                className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
              />
              <input
                type="number"
                min={0}
                value={newMaterialCost}
                onChange={(e) => setNewMaterialCost(e.target.value)}
                className="w-16 rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs"
                title="Estimated INR cost"
              />
              <button
                type="submit"
                disabled={busy || !newMaterialName.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* Precautions & Procedure */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3">
            <p className="inline-flex items-center gap-1.5 font-bold text-rose-900">
              <ShieldAlert className="h-3.5 w-3.5" />
              Repair Precautions
            </p>
            <ul className="mt-1.5 list-disc pl-4 text-rose-900 space-y-1">
              {diagnosis.repairPrecautions.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-bold text-slate-900">Suggested Repair Procedure</p>
            <ol className="mt-1.5 list-decimal pl-4 text-slate-700 space-y-1">
              {diagnosis.suggestedProcedure.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
