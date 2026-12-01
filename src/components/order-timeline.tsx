"use client";

import React from "react";
import { Check, CircleDot } from "lucide-react";
import { ServiceRequest } from "@/types/fixo";

const STAGES: Array<{ key: string; label: string }> = [
  { key: "submitted", label: "Request submitted" },
  { key: "finding", label: "Finding eligible vendors" },
  { key: "notified", label: "Vendors notified" },
  { key: "priority", label: "Priority allocation in progress" },
  { key: "accepted", label: "Vendor accepted" },
  { key: "consultation", label: "Consultation" },
  { key: "home_visit", label: "Home visit requested" },
  { key: "inspection", label: "Vendor inspection" },
  { key: "quote_submitted", label: "Quotation submitted" },
  { key: "negotiation", label: "Negotiation" },
  { key: "quote_approved", label: "Quote approved" },
  { key: "in_progress", label: "Work in progress" },
  { key: "completed", label: "Completed" },
];

function computeActiveStageIndex(req: ServiceRequest): number {
  switch (req.status) {
    case "DRAFT":
    case "ANALYSING":
      return 0;
    case "PENDING_VENDOR":
      return 1;
    case "VENDOR_NOTIFIED":
    case "OPEN_POOL":
      return req.allocations.length > 0 ? 3 : 2;
    case "ACCEPTED":
    case "VENDOR_RELEASED":
      return 4;
    case "CONSULTATION":
      return 5;
    case "HOME_VISIT_REQUESTED":
      return 6;
    case "INSPECTION":
      return 7;
    case "QUOTE_PENDING":
      return 8;
    case "NEGOTIATING":
    case "QUOTE_REJECTED":
      return 9;
    case "QUOTE_APPROVED":
      return 10;
    case "IN_PROGRESS":
      return 11;
    case "COMPLETED":
      return 12;
    default:
      return 0;
  }
}

export function OrderTimeline({ request }: { request: ServiceRequest }) {
  const activeIdx = computeActiveStageIndex(request);
  const isCancelled = request.status === "CANCELLED";

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-zinc-900">Live Order Progress</h3>
        <span className="font-mono text-[11px] text-zinc-500">
          {isCancelled ? "Cancelled" : `Stage ${activeIdx + 1} / ${STAGES.length}`}
        </span>
      </div>

      {/* 13-stage compact vertical stepper */}
      <div className="space-y-1.5">
        {STAGES.map((stage, idx) => {
          // Skip Home Visit visually if not requested & already past it
          if (
            stage.key === "home_visit" &&
            !request.homeVisitRequested &&
            activeIdx > 6
          ) {
            return null;
          }
          const done = !isCancelled && idx < activeIdx;
          const current = !isCancelled && idx === activeIdx;

          return (
            <div key={stage.key} className="flex items-center gap-2.5 text-xs">
              <div
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                  done
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : current
                      ? "border-orange-600 bg-orange-50 text-orange-600"
                      : "border-zinc-200 bg-zinc-50 text-zinc-300"
                }`}
              >
                {done ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <CircleDot className="h-3 w-3" />
                )}
              </div>
              <span
                className={
                  current
                    ? "font-bold text-zinc-950"
                    : done
                      ? "font-medium text-zinc-700"
                      : "text-zinc-400"
                }
              >
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Timestamped Event Feed */}
      <div className="border-t border-zinc-200 pt-3 space-y-1.5">
        <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
          Event Log
        </p>
        <div className="max-h-44 overflow-y-auto space-y-1.5">
          {request.timeline.map((item) => (
            <div
              key={item.id}
              className="flex items-start justify-between gap-2 text-[11px] text-zinc-700"
            >
              <span>• {item.message}</span>
              <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                {new Date(item.createdAt).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
