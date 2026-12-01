"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  LogOut,
  MapPin,
  Power,
  Settings,
  ShieldCheck,
  Star,
  Store,
  Unlock,
  Wrench,
  XCircle,
} from "lucide-react";
import { FixoLogo } from "@/components/fixo-logo";
import { InteractiveMap } from "@/components/interactive-map";
import { LocationPicker, SelectedLocationValue } from "@/components/location-picker";
import { NotificationsBell } from "@/components/notifications-bell";
import { QuoteNegotiationPanel } from "@/components/quote-negotiation-panel";
import { StatusBadge } from "@/components/status-badge";
import { AIRepairAssistant } from "@/components/vendor/ai-repair-assistant";
import { WebRTCConsultation } from "@/components/webrtc-consultation";
import { getCategoryName } from "@/lib/categories";
import { useFixoSync } from "@/lib/use-fixo-sync";
import {
  NotificationItem,
  PublicUser,
  ServiceRequest,
  VendorProfile,
} from "@/types/fixo";

export default function VendorPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  // Settings form state
  const [maxJobsInput, setMaxJobsInput] = useState(3);
  const [shopLoc, setShopLoc] = useState<SelectedLocationValue | null>(null);

  // Reject / Release inputs
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [releaseReason, setReleaseReason] = useState("");
  const [showReleaseModal, setShowReleaseModal] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live 500ms clock for 5-second priority countdowns
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const sessionRes = await fetch("/api/auth/session", { cache: "no-store" });
      const sessionData = await sessionRes.json();

      if (!sessionData.user || sessionData.user.role !== "vendor") {
        setUser(sessionData.user ?? null);
        setVendor(null);
        setLoading(false);
        return;
      }

      setUser(sessionData.user);
      setVendor(sessionData.vendorProfile);
      setNotifications(sessionData.notifications ?? []);

      if (sessionData.vendorProfile) {
        setMaxJobsInput(sessionData.vendorProfile.maxActiveJobs ?? 3);
        setShopLoc((prev) =>
          prev ?? {
            areaName: sessionData.vendorProfile.location.areaName,
            address: sessionData.vendorProfile.location.address,
            lat: sessionData.vendorProfile.location.lat,
            lng: sessionData.vendorProfile.location.lng,
            source: "MAP_PIN",
          }
        );
      }

      const reqRes = await fetch("/api/requests", { cache: "no-store" });
      if (reqRes.ok) {
        const reqData = await reqRes.json();
        setRequests(reqData.requests ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const { syncMode, connected } = useFixoSync(loadData);

  const incomingRequests = useMemo(() => {
    if (!vendor) return [];
    return requests.filter(
      (r) =>
        (r.status === "VENDOR_NOTIFIED" || r.status === "OPEN_POOL") &&
        !r.acceptedVendorId &&
        r.allocations.some((a) => a.vendorId === vendor.id && a.status !== "REJECTED")
    );
  }, [requests, vendor]);

  const acceptedJobs = useMemo(() => {
    if (!vendor) return [];
    return requests.filter(
      (r) =>
        r.acceptedVendorId === vendor.id &&
        !["COMPLETED", "CANCELLED", "VENDOR_RELEASED"].includes(r.status)
    );
  }, [requests, vendor]);

  const completedJobs = useMemo(() => {
    if (!vendor) return [];
    return requests.filter(
      (r) => r.acceptedVendorId === vendor.id && r.status === "COMPLETED"
    );
  }, [requests, vendor]);

  const activeJob =
    requests.find((r) => r.id === selectedJobId && r.acceptedVendorId === vendor?.id) ??
    acceptedJobs[0] ??
    completedJobs[0] ??
    null;

  async function handleLogout() {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/login");
  }

  async function handleToggleOnline() {
    if (!vendor) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/vendors/${vendor.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOnline: !vendor.isOnline }),
      });
      if (!res.ok) {
        const d = await res.json();
        setErrorMsg(d.error || "Could not update availability");
      }
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!vendor || !shopLoc) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/vendors/${vendor.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxActiveJobs: Number(maxJobsInput),
          location: {
            areaName: shopLoc.areaName,
            address: shopLoc.address,
            lat: shopLoc.lat,
            lng: shopLoc.lng,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save settings");
        return;
      }
      setShowSettings(false);
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleAllocation(
    requestId: string,
    action: "accept" | "reject" | "release"
  ) {
    setBusy(true);
    setErrorMsg(null);
    try {
      const reason =
        action === "release"
          ? releaseReason.trim()
          : rejectReasons[requestId]?.trim();
      const res = await fetch(`/api/requests/${requestId}/allocate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Allocation request failed");
        await loadData();
        return;
      }
      if (action === "accept") {
        setSelectedJobId(requestId);
      }
      if (action === "release") {
        setShowReleaseModal(false);
        setReleaseReason("");
      }
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleJobStatus(
    requestId: string,
    action: "start_inspection" | "start_repair" | "complete_job"
  ) {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/requests/${requestId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not update job status");
        return;
      }
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl p-6 space-y-6">
        <div className="h-14 rounded-xl bg-zinc-200 animate-pulse" />
        <div className="grid grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-zinc-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!user || user.role !== "vendor" || !vendor) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] px-4">
        <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 text-center">
          <FixoLogo subtitle="VENDOR WORKBENCH" />
          <h1 className="mt-4 text-lg font-bold text-zinc-950">
            Vendor Account Required
          </h1>
          <p className="mt-1.5 text-xs text-zinc-600">
            Sign in with your service provider account to manage incoming requests and active jobs.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              href="/login?next=/vendor"
              className="rounded-lg bg-zinc-950 py-2.5 text-sm font-semibold text-white"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-lg border border-zinc-300 py-2 text-xs font-semibold text-zinc-700"
            >
              Register Shop
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const completedRevenueInr = completedJobs.reduce(
    (sum, j) => sum + (j.quote?.status === "APPROVED" ? j.quote.amountInr : 0),
    0
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      {/* Desktop Top Bar */}
      <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/">
              <FixoLogo size="sm" subtitle="VENDOR WORKBENCH" />
            </Link>
            <div className="hidden md:flex items-center gap-2.5 border-l border-zinc-200 pl-4">
              {vendor.shopPhotoUrl ? (
                <img
                  src={vendor.shopPhotoUrl}
                  alt={vendor.shopName}
                  className="h-8 w-10 rounded border border-zinc-200 object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded border border-zinc-200 bg-zinc-50 text-zinc-700">
                  <Store className="h-4 w-4" />
                </div>
              )}
              <div>
                <p className="text-xs font-bold text-zinc-950">
                  {vendor.fullName} · {vendor.shopName}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {vendor.location.areaName} · Capacity {acceptedJobs.length}/
                  {vendor.maxActiveJobs} · {vendor.categories.map(getCategoryName).join(", ")}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {syncMode === "SUPABASE" ? "Cloud Sync" : "Live Sync"}
            </span>

            <span
              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold ${
                vendor.approvalStatus === "APPROVED" && !vendor.isSuspended
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : vendor.approvalStatus === "PENDING"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {vendor.isSuspended ? "Suspended" : vendor.approvalStatus}
            </span>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleOnline()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                vendor.isOnline
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-zinc-200 text-zinc-700 hover:bg-zinc-300"
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {vendor.isOnline ? "Online" : "Offline"}
            </button>

            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <Settings className="h-3.5 w-3.5" />
              Shop Settings
            </button>

            <NotificationsBell
              notifications={notifications}
              onMarkRead={loadData}
            />

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {(vendor.approvalStatus !== "APPROVED" || vendor.isSuspended) && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">
                {vendor.isSuspended
                  ? "Your vendor account is currently suspended."
                  : `Your vendor profile is ${vendor.approvalStatus}.`}
              </p>
              <p className="mt-0.5">
                Only approved, active accounts receive live customer dispatch notifications.
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Availability & Shop Location Editor */}
        {showSettings && shopLoc && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-950">
                Availability, Job Capacity &amp; Shop Location
              </h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="text-xs font-semibold text-zinc-500 hover:text-zinc-900"
              >
                Close
              </button>
            </div>

            <div className="max-w-xs">
              <label className="block text-xs font-semibold text-zinc-700">
                Maximum Concurrent Active Jobs
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={maxJobsInput}
                onChange={(e) => setMaxJobsInput(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <LocationPicker
              value={shopLoc}
              onChange={setShopLoc}
              heightClass="h-56"
            />

            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              Save Shop Settings
            </button>
          </form>
        )}

        {/* Real Metrics Row (No Fixo Pass, No Fake Stats) */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">
              Incoming Queue
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-orange-600">
              {incomingRequests.length}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">
              Active Jobs
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-zinc-950">
              {acceptedJobs.length} / {vendor.maxActiveJobs}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">
              Completed Jobs
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700">
              {vendor.completedJobsCount}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">
              Customer Rating
            </p>
            <p className="mt-1 inline-flex items-center gap-1 font-mono text-2xl font-bold text-zinc-950">
              {vendor.ratingCount > 0 ? vendor.ratingAverage : "—"}
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">
              Approved Quotes Total
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-zinc-950">
              ₹{completedRevenueInr}
            </p>
          </div>
        </div>

        {/* Two-Column Workbench */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Simultaneous Incoming Request Queue + Active Jobs */}
          <div className="lg:col-span-5 space-y-5">
            <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-4 py-3">
                <div className="flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-orange-600" />
                  <h2 className="text-sm font-bold text-zinc-950">
                    Incoming Request Queue ({incomingRequests.length})
                  </h2>
                </div>
                <span className="text-[11px] text-zinc-500">5s proximity priority</span>
              </div>

              <div className="p-4 space-y-4">
                {incomingRequests.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50 p-6 text-center text-xs text-zinc-500">
                    No matching service requests in your queue right now.
                    {!vendor.isOnline && " Switch Online above to receive dispatch alerts."}
                  </div>
                ) : (
                  incomingRequests.map((req) => {
                    const myAlloc = req.allocations.find(
                      (a) => a.vendorId === vendor.id
                    );
                    const isPriorityActive =
                      req.allocationMode === "PRIORITY_WINDOW" &&
                      myAlloc?.status === "PRIORITY_ACTIVE";
                    const isOpenPool = req.allocationMode === "OPEN_POOL";
                    const canAccept = isPriorityActive || isOpenPool;

                    const remainingSec = myAlloc?.windowEndsAt
                      ? Math.max(
                          0,
                          Math.ceil((Date.parse(myAlloc.windowEndsAt) - nowMs) / 1000)
                        )
                      : 0;

                    return (
                      <div
                        key={req.id}
                        className={`rounded-xl border p-4 space-y-3 ${
                          isPriorityActive
                            ? "border-orange-500 bg-orange-50/40"
                            : isOpenPool
                              ? "border-blue-300 bg-blue-50/30"
                              : "border-zinc-200 bg-white"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-zinc-950 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                Rank #{myAlloc?.rank ?? "?"} · {myAlloc?.distanceKm ?? "?"} km
                              </span>
                              <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                                {getCategoryName(req.category)}
                              </span>
                            </div>
                            <h3 className="mt-1.5 text-sm font-bold text-zinc-950">
                              {req.title}
                            </h3>
                          </div>
                          {req.diagnosis && (
                            <span className="shrink-0 font-mono text-xs font-bold text-zinc-900">
                              ₹{req.diagnosis.estimatedCostMinInr}–₹
                              {req.diagnosis.estimatedCostMaxInr}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-zinc-600">{req.description}</p>
                        <p className="text-[11px] text-zinc-500">
                          Area: <strong>{req.location.areaName}</strong>
                        </p>

                        {req.media.length > 0 && (
                          <div className="grid grid-cols-2 gap-2">
                            {req.media.slice(0, 2).map((m) =>
                              m.kind === "image" ? (
                                <img
                                  key={m.id}
                                  src={m.url}
                                  alt={m.name}
                                  className="h-24 w-full rounded-lg border border-zinc-200 object-cover"
                                />
                              ) : (
                                <video
                                  key={m.id}
                                  src={m.url}
                                  controls
                                  className="h-24 w-full rounded-lg border border-zinc-200 object-cover bg-black"
                                />
                              )
                            )}
                          </div>
                        )}

                        {/* Priority Countdown / Waiting Notice */}
                        {isPriorityActive && (
                          <div className="flex items-center justify-between rounded-lg border border-orange-300 bg-orange-100/70 px-3 py-2 text-xs font-bold text-orange-950">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-4 w-4 text-orange-700" />
                              Your priority acceptance window:
                            </span>
                            <span className="font-mono text-sm tabular-nums">
                              00:0{remainingSec}
                            </span>
                          </div>
                        )}

                        {!isPriorityActive && !isOpenPool && (
                          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
                            <p className="font-semibold">
                              Request available. Priority currently assigned to a closer professional.
                            </p>
                            <p className="mt-0.5 text-[11px] text-zinc-500">
                              Your estimated position: Rank #{myAlloc?.rank} (current active rank: #
                              {req.currentPriorityRank ?? "?"})
                            </p>
                          </div>
                        )}

                        {isOpenPool && (
                          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900">
                            Priority windows ended — open for immediate acceptance.
                          </div>
                        )}

                        <input
                          type="text"
                          value={rejectReasons[req.id] || ""}
                          onChange={(e) =>
                            setRejectReasons((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional decline reason..."
                          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs"
                        />

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={busy || !canAccept}
                            onClick={() => void handleAllocation(req.id, "accept")}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:bg-zinc-200 disabled:text-zinc-500"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Accept Request
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAllocation(req.id, "reject")}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <XCircle className="h-4 w-4" />
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Assigned & Completed Jobs List */}
            <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
              <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3">
                <h2 className="text-sm font-bold text-zinc-950">
                  Your Jobs ({acceptedJobs.length + completedJobs.length})
                </h2>
              </div>
              <div className="divide-y divide-zinc-200">
                {[...acceptedJobs, ...completedJobs].length === 0 ? (
                  <p className="p-4 text-xs text-zinc-500">
                    No active or completed jobs yet. Accept a request from your incoming queue to begin.
                  </p>
                ) : (
                  [...acceptedJobs, ...completedJobs].map((job) => (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => setSelectedJobId(job.id)}
                      className={`w-full p-3.5 text-left transition hover:bg-zinc-50 ${
                        activeJob?.id === job.id ? "bg-orange-50/50" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-zinc-950 truncate">
                          {job.title}
                        </p>
                        <StatusBadge status={job.status} />
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-600">
                        {job.customerName} · {job.location.areaName}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Right: Active Job Workbench */}
          <div className="lg:col-span-7 space-y-5">
            {!activeJob ? (
              <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center space-y-4">
                <Wrench className="mx-auto h-7 w-7 text-zinc-400" />
                <div>
                  <h2 className="text-base font-bold text-zinc-950">
                    No Job Selected
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                    Accept a request from the incoming queue to inspect customer attachments, run WebRTC video consultations, use AI Repair Assistant, and negotiate quotes.
                  </p>
                </div>
                <InteractiveMap
                  centerLat={vendor.location.lat}
                  centerLng={vendor.location.lng}
                  primaryLabel={vendor.shopName}
                  heightClass="h-60"
                />
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-orange-600">
                        {getCategoryName(activeJob.category)}
                      </p>
                      <h2 className="text-lg font-bold text-zinc-950">
                        {activeJob.title}
                      </h2>
                    </div>
                    <StatusBadge status={activeJob.status} />
                  </div>

                  <p className="text-xs text-zinc-700">{activeJob.description}</p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-zinc-500">Customer Contact</p>
                      <p className="font-bold text-zinc-950">
                        {activeJob.customerName} ({activeJob.customerPhone})
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-zinc-500">Service Address</p>
                      <p className="inline-flex items-start gap-1 font-medium text-zinc-800">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600" />
                        {activeJob.location.address}
                      </p>
                    </div>
                  </div>

                  {activeJob.media.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {activeJob.media.map((m) =>
                        m.kind === "video" ? (
                          <video
                            key={m.id}
                            src={m.url}
                            controls
                            className="h-28 w-full rounded-lg border border-zinc-200 object-cover bg-black"
                          />
                        ) : (
                          <img
                            key={m.id}
                            src={m.url}
                            alt={m.name}
                            className="h-28 w-full rounded-lg border border-zinc-200 object-cover"
                          />
                        )
                      )}
                    </div>
                  )}

                  {!["COMPLETED", "CANCELLED", "VENDOR_RELEASED"].includes(
                    activeJob.status
                  ) && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-3">
                      {activeJob.status === "HOME_VISIT_REQUESTED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleJobStatus(activeJob.id, "start_inspection")
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900"
                        >
                          <ClipboardCheck className="h-4 w-4" />
                          Start On-Site Inspection
                        </button>
                      )}

                      {activeJob.status === "QUOTE_APPROVED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleJobStatus(activeJob.id, "start_repair")
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          <Wrench className="h-4 w-4" />
                          Start Approved Repair
                        </button>
                      )}

                      {["ACCEPTED", "CONSULTATION", "QUOTE_APPROVED", "IN_PROGRESS"].includes(
                        activeJob.status
                      ) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleJobStatus(activeJob.id, "complete_job")
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Mark Job Completed
                        </button>
                      )}

                      {activeJob.status !== "IN_PROGRESS" && (
                        <button
                          type="button"
                          onClick={() => setShowReleaseModal(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 ml-auto"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          Release Assignment
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Real WebRTC Video Consultation */}
                {!["COMPLETED", "CANCELLED"].includes(activeJob.status) && (
                  <WebRTCConsultation
                    request={activeJob}
                    role="vendor"
                    counterpartyName={activeJob.customerName}
                    onRefresh={loadData}
                  />
                )}

                {/* Quote Submission & Negotiation */}
                <QuoteNegotiationPanel
                  request={activeJob}
                  role="vendor"
                  onRefresh={loadData}
                />

                {/* AI Repair Assistant */}
                {activeJob.diagnosis && (
                  <AIRepairAssistant
                    requestId={activeJob.id}
                    diagnosis={activeJob.diagnosis}
                    onRefresh={loadData}
                  />
                )}

                {/* Job Map */}
                <InteractiveMap
                  centerLat={activeJob.location.lat}
                  centerLng={activeJob.location.lng}
                  primaryLabel="Customer Location"
                  vendors={[
                    {
                      id: vendor.id,
                      fullName: vendor.fullName,
                      shopName: vendor.shopName,
                      categories: vendor.categories,
                      isOnline: vendor.isOnline,
                      approvalStatus: vendor.approvalStatus,
                      location: vendor.location,
                    },
                  ]}
                  acceptedVendorId={vendor.id}
                  heightClass="h-56"
                />
              </>
            )}
          </div>
        </div>
      </main>

      {/* Release Assignment Modal */}
      {showReleaseModal && activeJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
            <h3 className="text-base font-bold text-zinc-950">
              Release Accepted Request?
            </h3>
            <p className="text-xs text-zinc-600">
              The customer will be notified and can re-allocate this job to another nearby specialist or cancel it.
            </p>
            <input
              type="text"
              required
              value={releaseReason}
              onChange={(e) => setReleaseReason(e.target.value)}
              placeholder="Reason for releasing (e.g. Spare part unavailable)"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReleaseModal(false)}
                className="rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-semibold text-zinc-700"
              >
                Keep Job
              </button>
              <button
                type="button"
                disabled={busy || !releaseReason.trim()}
                onClick={() => void handleAllocation(activeJob.id, "release")}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                Confirm Release
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
