import React from "react";
import { STATUS_LABELS } from "@/lib/state-machine";
import { RequestStatus } from "@/types/fixo";

const STATUS_STYLES: Record<RequestStatus, string> = {
  DRAFT: "bg-zinc-100 text-zinc-700 border-zinc-200",
  ANALYSING: "bg-amber-50 text-amber-800 border-amber-200",
  PENDING_VENDOR: "bg-amber-50 text-amber-800 border-amber-200",
  VENDOR_NOTIFIED: "bg-orange-50 text-orange-800 border-orange-200",
  OPEN_POOL: "bg-blue-50 text-blue-800 border-blue-200",
  ACCEPTED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  VENDOR_RELEASED: "bg-amber-50 text-amber-900 border-amber-300",
  CONSULTATION: "bg-sky-50 text-sky-800 border-sky-200",
  HOME_VISIT_REQUESTED: "bg-indigo-50 text-indigo-800 border-indigo-200",
  INSPECTION: "bg-indigo-50 text-indigo-800 border-indigo-200",
  QUOTE_PENDING: "bg-amber-50 text-amber-900 border-amber-300",
  NEGOTIATING: "bg-orange-50 text-orange-900 border-orange-300",
  QUOTE_APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  QUOTE_REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  IN_PROGRESS: "bg-sky-50 text-sky-900 border-sky-200",
  COMPLETED: "bg-emerald-100 text-emerald-900 border-emerald-300",
  CANCELLED: "bg-zinc-100 text-zinc-600 border-zinc-300",
  NO_VENDOR_AVAILABLE: "bg-rose-50 text-rose-800 border-rose-200",
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold tracking-tight ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
