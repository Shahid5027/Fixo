"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  IndianRupee,
  Lock,
  MessageSquarePlus,
  XCircle,
} from "lucide-react";
import { ServiceRequest } from "@/types/fixo";

interface QuoteNegotiationPanelProps {
  request: ServiceRequest;
  role: "customer" | "vendor";
  onRefresh: () => Promise<void>;
}

export function QuoteNegotiationPanel({
  request,
  role,
  onRefresh,
}: QuoteNegotiationPanelProps) {
  const quote = request.quote;
  const diag = request.diagnosis;

  // Vendor initial/revised quote fields
  const [labour, setLabour] = useState(String(quote?.labourChargesInr ?? 250));
  const [material, setMaterial] = useState(String(quote?.materialChargesInr ?? 150));
  const [additional, setAdditional] = useState(String(quote?.additionalChargesInr ?? 0));
  const [notes, setNotes] = useState(
    quote?.breakdownNotes ?? "Inspection labour and replacement spares"
  );
  const [validHours, setValidHours] = useState("24");

  // Customer counter-offer fields
  const [showCounterForm, setShowCounterForm] = useState(false);
  const [counterAmount, setCounterAmount] = useState(
    String(quote ? Math.max(50, quote.amountInr - 100) : 350)
  );
  const [counterNote, setCounterNote] = useState("");

  // Vendor revision mode
  const [showReviseForm, setShowReviseForm] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const computedTotal =
    (Number(labour) || 0) + (Number(material) || 0) + (Number(additional) || 0);

  async function submitInitialQuote(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/requests/${request.id}/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          labourChargesInr: Number(labour) || 0,
          materialChargesInr: Number(material) || 0,
          additionalChargesInr: Number(additional) || 0,
          breakdownNotes: notes.trim(),
          validHours: Number(validHours) || 24,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send quotation");
        return;
      }
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function sendNegotiationAction(payload: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/requests/${request.id}/quote`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update negotiation");
        return;
      }
      setShowCounterForm(false);
      setShowReviseForm(false);
      setCounterNote("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  // Case 1: No quote submitted yet
  if (!quote) {
    if (role === "customer") {
      return (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 text-xs text-zinc-600">
          <p className="font-semibold text-zinc-900">Repair Quotation</p>
          <p className="mt-1">
            Waiting for the assigned professional to inspect the issue and submit an itemized repair quotation.
            {diag &&
              ` AI estimated range: ₹${diag.estimatedCostMinInr}–₹${diag.estimatedCostMaxInr}.`}
          </p>
        </div>
      );
    }

    if (request.status === "COMPLETED" || request.status === "CANCELLED") {
      return null;
    }

    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-900">
            <IndianRupee className="h-4 w-4 text-orange-600" />
            Submit Repair Quotation
          </h3>
          {diag && (
            <span className="font-mono text-xs text-zinc-500">
              AI Est: ₹{diag.estimatedCostMinInr}–₹{diag.estimatedCostMaxInr}
            </span>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={submitInitialQuote} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-700">
                Labour (₹)
              </label>
              <input
                type="number"
                min={0}
                required
                value={labour}
                onChange={(e) => setLabour(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-700">
                Materials (₹)
              </label>
              <input
                type="number"
                min={0}
                required
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-700">
                Additional (₹)
              </label>
              <input
                type="number"
                min={0}
                value={additional}
                onChange={(e) => setAdditional(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-700">
                Validity (hrs)
              </label>
              <input
                type="number"
                min={1}
                max={168}
                value={validHours}
                onChange={(e) => setValidHours(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-zinc-700">
              Breakdown Notes
            </label>
            <input
              type="text"
              required
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
            <span className="text-xs font-semibold text-zinc-900">
              Total Quote:{" "}
              <span className="font-mono text-base font-bold">₹{computedTotal}</span>
            </span>
            <button
              type="submit"
              disabled={busy || computedTotal < 50}
              className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              Send Quotation to Customer
            </button>
          </div>
        </form>
      </div>
    );
  }

  const isMyTurn = quote.awaitingResponseFrom === role;
  const isLocked = quote.status === "APPROVED";
  const isEnded = quote.status === "REJECTED" || quote.status === "CLOSED";

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-zinc-900">
            Quotation &amp; Price Negotiation
          </h3>
          <p className="text-[11px] text-zinc-500">
            Valid until {new Date(quote.validUntil).toLocaleString("en-IN")}
            {diag && ` · AI Estimate: ₹${diag.estimatedCostMinInr}–₹${diag.estimatedCostMaxInr}`}
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-lg font-bold text-zinc-950">₹{quote.amountInr}</p>
          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
              isLocked
                ? "bg-emerald-100 text-emerald-800"
                : isEnded
                  ? "bg-rose-100 text-rose-800"
                  : "bg-amber-100 text-amber-800"
            }`}
          >
            {isLocked && <Lock className="h-2.5 w-2.5" />}
            {quote.status}
          </span>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}

        {/* Itemized Breakdown */}
        <div className="grid grid-cols-3 gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-center text-xs">
          <div>
            <p className="text-[10px] font-semibold uppercase text-zinc-500">Labour</p>
            <p className="mt-0.5 font-mono font-bold text-zinc-900">
              ₹{quote.labourChargesInr}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase text-zinc-500">Materials</p>
            <p className="mt-0.5 font-mono font-bold text-zinc-900">
              ₹{quote.materialChargesInr}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase text-zinc-500">Additional</p>
            <p className="mt-0.5 font-mono font-bold text-zinc-900">
              ₹{quote.additionalChargesInr}
            </p>
          </div>
        </div>

        <p className="text-xs text-zinc-600">{quote.breakdownNotes}</p>

        {/* Negotiation History */}
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
            <Clock className="h-3.5 w-3.5" />
            Negotiation History ({quote.negotiationHistory.length})
          </p>
          <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto">
            {quote.negotiationHistory.map((offer) => (
              <div
                key={offer.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono text-[10px] font-bold text-zinc-500 mr-1.5">
                    R{offer.round}
                  </span>
                  <span className="font-semibold text-zinc-900">{offer.actorName}</span>{" "}
                  <span className="text-zinc-600">({offer.action.replace("_", " ")})</span>
                  {offer.note && (
                    <p className="mt-0.5 text-[11px] text-zinc-500">{offer.note}</p>
                  )}
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-zinc-900">
                    ₹{offer.totalAmountInr}
                  </span>
                  <p className="text-[10px] text-zinc-400">
                    {new Date(offer.createdAt).toLocaleTimeString("en-IN")}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Turn-Based Controls */}
        {!isLocked && !isEnded && (
          <div className="border-t border-zinc-200 pt-3 space-y-3">
            {!isMyTurn ? (
              <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                <span>
                  Waiting for {quote.awaitingResponseFrom} to respond to the current offer (₹{quote.amountInr}).
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendNegotiationAction({ action: "close" })}
                  className="text-[11px] font-semibold text-rose-700 hover:underline"
                >
                  End Negotiation
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sendNegotiationAction({ action: "accept" })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Accept ₹{quote.amountInr}
                  </button>

                  {role === "customer" && (
                    <button
                      type="button"
                      onClick={() => setShowCounterForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-900 hover:bg-orange-100"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      Counter-Offer
                    </button>
                  )}

                  {role === "vendor" && (
                    <button
                      type="button"
                      onClick={() => setShowReviseForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-50"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      Send Revised Quote
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sendNegotiationAction({ action: "reject" })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>

                {showCounterForm && role === "customer" && (
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-2.5">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-700">
                          Your Offer (₹)
                        </label>
                        <input
                          type="number"
                          min={50}
                          value={counterAmount}
                          onChange={(e) => setCounterAmount(e.target.value)}
                          className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-zinc-700">
                          Note (optional)
                        </label>
                        <input
                          type="text"
                          value={counterNote}
                          onChange={(e) => setCounterNote(e.target.value)}
                          placeholder="e.g. Can you do ₹500 including capacitor?"
                          className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void sendNegotiationAction({
                          action: "counter",
                          totalAmountInr: Number(counterAmount) || 50,
                          note: counterNote,
                        })
                      }
                      className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Send Counter-Offer
                    </button>
                  </div>
                )}

                {showReviseForm && role === "vendor" && (
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-2.5">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-700">
                          Labour (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={labour}
                          onChange={(e) => setLabour(e.target.value)}
                          className="mt-1 w-full rounded border border-zinc-300 bg-white px-2 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-700">
                          Materials (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={material}
                          onChange={(e) => setMaterial(e.target.value)}
                          className="mt-1 w-full rounded border border-zinc-300 bg-white px-2 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-700">
                          Additional (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={additional}
                          onChange={(e) => setAdditional(e.target.value)}
                          className="mt-1 w-full rounded border border-zinc-300 bg-white px-2 py-1.5 font-mono text-xs"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Revised breakdown note..."
                      className="w-full rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy || computedTotal < 50}
                      onClick={() =>
                        void sendNegotiationAction({
                          action: "revise",
                          labourChargesInr: Number(labour) || 0,
                          materialChargesInr: Number(material) || 0,
                          additionalChargesInr: Number(additional) || 0,
                          note: notes,
                        })
                      }
                      className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Send Revised Quote (₹{computedTotal})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
