"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Ban,
  Camera,
  Clock,
  Compass,
  History,
  Home,
  LogOut,
  MapPin,
  PlusCircle,
  RefreshCw,
  Search,
  Star,
  Wrench,
} from "lucide-react";
import { CategoryIcon } from "@/components/category-icon";
import { ProblemWizard } from "@/components/customer/problem-wizard";
import { FixoLogo } from "@/components/fixo-logo";
import { InteractiveMap, MapVendorPin } from "@/components/interactive-map";
import { NotificationsBell } from "@/components/notifications-bell";
import { OrderTimeline } from "@/components/order-timeline";
import { QuoteNegotiationPanel } from "@/components/quote-negotiation-panel";
import { StatusBadge } from "@/components/status-badge";
import { WebRTCConsultation } from "@/components/webrtc-consultation";
import { calculateDistanceKm } from "@/lib/bengaluru";
import { SERVICE_CATEGORIES, getCategoryName } from "@/lib/categories";
import { useFixoSync } from "@/lib/use-fixo-sync";
import {
  CustomerProfile,
  NotificationItem,
  PublicUser,
  ServiceCategoryId,
  ServiceRequest,
} from "@/types/fixo";

type Tab = "home" | "discover" | "report" | "track" | "history";

function CustomerAppContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCatParam = searchParams.get("category") as ServiceCategoryId | null;

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [vendors, setVendors] = useState<MapVendorPin[]>([]);
  const [tab, setTab] = useState<Tab>(initialCatParam ? "report" : "home");
  const [wizardCategory, setWizardCategory] = useState<ServiceCategoryId | undefined>(
    initialCatParam ?? undefined
  );
  const [discoverCategory, setDiscoverCategory] = useState<ServiceCategoryId | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);

  // Cancellation modal state
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [confirmInProgress, setConfirmInProgress] = useState(false);

  // Rating state
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live 1s clock for countdown rendering
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const sessionRes = await fetch("/api/auth/session", { cache: "no-store" });
      const sessionData = await sessionRes.json();

      if (!sessionData.user || sessionData.user.role !== "customer") {
        setUser(sessionData.user ?? null);
        setLoading(false);
        return;
      }

      setUser(sessionData.user);
      setProfile(sessionData.customerProfile);
      setNotifications(sessionData.notifications ?? []);

      const [reqRes, vendRes] = await Promise.all([
        fetch("/api/requests", { cache: "no-store" }),
        fetch("/api/vendors", { cache: "no-store" }),
      ]);
      if (reqRes.ok) {
        const reqData = await reqRes.json();
        setRequests(reqData.requests ?? []);
      }
      if (vendRes.ok) {
        const vendData = await vendRes.json();
        setVendors(vendData.vendors ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const { syncMode, connected } = useFixoSync(loadData);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SERVICE_CATEGORIES;
    return SERVICE_CATEGORIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.shortDesc.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const nearbyVendors = useMemo(() => {
    if (!profile) return [];
    return vendors
      .filter((v) => v.isOnline && v.approvalStatus === "APPROVED")
      .filter((v) =>
        discoverCategory === "all" ? true : v.categories.includes(discoverCategory)
      )
      .map((v) => ({
        ...v,
        distanceKm: calculateDistanceKm(
          profile.lat,
          profile.lng,
          v.location.lat,
          v.location.lng
        ),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [vendors, profile, discoverCategory]);

  const activeRequests = useMemo(
    () => requests.filter((r) => !["COMPLETED", "CANCELLED"].includes(r.status)),
    [requests]
  );

  const activeRequest =
    requests.find((r) => r.id === selectedRequestId) ??
    activeRequests[0] ??
    requests[0] ??
    null;

  async function handleLogout() {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/login");
  }

  async function handleCancelSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTargetId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/requests/${cancelTargetId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: cancelReason.trim() || undefined,
          confirmInProgress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not cancel request");
        return;
      }
      setCancelTargetId(null);
      setCancelReason("");
      setConfirmInProgress(false);
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleReallocate(reqId: string) {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/requests/${reqId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reallocate" }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "No eligible vendors currently available");
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestHomeVisit(reqId: string) {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/requests/${reqId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_home_visit" }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Failed to request home visit");
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitReview(e: React.FormEvent, reqId: string) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/requests/${reqId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating: ratingStars,
          comment: ratingComment.trim() || "Service completed satisfactorily.",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not submit review");
        return;
      }
      setRatingComment("");
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-lg p-6 space-y-4">
        <div className="h-14 rounded-xl bg-zinc-200 animate-pulse" />
        <div className="h-36 rounded-xl bg-zinc-200 animate-pulse" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 rounded-xl bg-zinc-200 animate-pulse" />
          <div className="h-24 rounded-xl bg-zinc-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user || user.role !== "customer") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] px-4">
        <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 text-center">
          <FixoLogo subtitle="CUSTOMER APP" />
          <h1 className="mt-4 text-lg font-bold text-zinc-950">
            Customer Account Required
          </h1>
          <p className="mt-1.5 text-xs text-zinc-600">
            Sign in with a customer account to report problems and track professionals.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              href="/login?next=/customer"
              className="rounded-lg bg-zinc-950 py-2.5 text-sm font-semibold text-white"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-lg border border-zinc-300 py-2 text-xs font-semibold text-zinc-700"
            >
              Create Customer Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const assignedVendor = activeRequest?.acceptedVendorId
    ? vendors.find((v) => v.id === activeRequest.acceptedVendorId)
    : null;

  const cancelTargetReq = requests.find((r) => r.id === cancelTargetId) ?? null;

  return (
    <div className="min-h-screen bg-zinc-100 pb-20 sm:py-6">
      <div className="mx-auto min-h-screen sm:min-h-[calc(100vh-3rem)] max-w-lg sm:rounded-2xl sm:border sm:border-zinc-200 bg-[#FAFAFA] overflow-hidden flex flex-col">
        {/* Top Mobile Header */}
        <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <Link href="/">
              <FixoLogo size="sm" />
            </Link>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    connected ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {syncMode === "SUPABASE" ? "Cloud" : "Live"}
              </span>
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

          <div className="mt-2 flex items-center justify-between text-xs">
            <div>
              <p className="font-semibold text-zinc-950">{user.name}</p>
              <p className="inline-flex items-center gap-1 text-zinc-500">
                <MapPin className="h-3 w-3 text-orange-600" />
                {profile?.defaultArea || "Location not set"}
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* TAB: HOME */}
          {tab === "home" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-200 bg-zinc-950 p-4 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-400">
                  AI-Assisted Triage
                </p>
                <h1 className="mt-1 text-lg font-bold">What needs fixing today?</h1>
                <p className="mt-1 text-xs text-zinc-300">
                  Upload photos or videos (up to 10 MB), get an instant estimate, and dispatch nearby verified pros.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setWizardCategory(undefined);
                    setTab("report");
                  }}
                  className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-orange-600 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  <Camera className="h-4 w-4" />
                  Report a Problem
                </button>
              </div>

              {activeRequests.length > 0 && (
                <div className="rounded-xl border border-orange-200 bg-white p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-orange-600">
                      Active Request ({activeRequests.length})
                    </span>
                    <StatusBadge status={activeRequests[0].status} />
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-zinc-950">
                    {activeRequests[0].title}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    {getCategoryName(activeRequests[0].category)} ·{" "}
                    {activeRequests[0].location.areaName}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRequestId(activeRequests[0].id);
                      setTab("track");
                    }}
                    className="mt-3 w-full rounded-lg bg-zinc-950 py-2 text-xs font-semibold text-white"
                  >
                    Open Live Tracking
                  </button>
                </div>
              )}

              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search service categories..."
                  className="w-full rounded-lg border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-zinc-950 focus:outline-none"
                />
              </div>

              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Service Categories ({filteredCategories.length})
                </h2>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  {filteredCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setWizardCategory(cat.id);
                        setTab("report");
                      }}
                      className="rounded-xl border border-zinc-200 bg-white p-3 text-left transition hover:border-zinc-950"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900">
                          <CategoryIcon categoryId={cat.id} className="h-4 w-4" />
                        </div>
                        <span className="font-mono text-[10px] text-zinc-500">
                          {cat.typicalPriceRange}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-bold text-zinc-950">{cat.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-500">
                        {cat.shortDesc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: NEARBY PRO DISCOVERY */}
          {tab === "discover" && profile && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-zinc-950">
                  Nearby Approved Professionals
                </h2>
                <select
                  value={discoverCategory}
                  onChange={(e) =>
                    setDiscoverCategory(e.target.value as ServiceCategoryId | "all")
                  }
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                >
                  <option value="all">All Categories</option>
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <InteractiveMap
                centerLat={profile.lat}
                centerLng={profile.lng}
                primaryLabel="Your Saved Location"
                vendors={nearbyVendors}
                heightClass="h-64"
              />

              {nearbyVendors.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-500">
                  No online approved professionals registered in this category yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {nearbyVendors.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-xl border border-zinc-200 bg-white p-3.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-zinc-950">{v.shopName}</p>
                          <p className="text-zinc-600">
                            {v.fullName} · {v.location.areaName}
                          </p>
                        </div>
                        <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-900">
                          {v.distanceKm} km
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] text-zinc-500">
                        {v.categories.map(getCategoryName).join(", ")}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: REPORT PROBLEM */}
          {tab === "report" && profile && (
            <ProblemWizard
              initialCategory={wizardCategory}
              defaultLocation={{
                areaName: profile.defaultArea,
                address: profile.defaultAddress,
                lat: profile.lat,
                lng: profile.lng,
                source: "MAP_PIN",
              }}
              savedAddresses={profile.savedAddresses ?? []}
              onAddressSaved={loadData}
              onCancel={() => setTab("home")}
              onCreated={async (requestId) => {
                await loadData();
                setSelectedRequestId(requestId);
                setTab("track");
              }}
            />
          )}

          {/* TAB: LIVE TRACKING */}
          {tab === "track" && (
            <div className="space-y-4">
              {!activeRequest ? (
                <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center">
                  <Wrench className="mx-auto h-7 w-7 text-zinc-400" />
                  <p className="mt-3 text-sm font-bold text-zinc-950">
                    No Service Requests Yet
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Report a repair issue to track live vendor matching, WebRTC consultation, and quote negotiation.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("report")}
                    className="mt-4 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Report a Problem
                  </button>
                </div>
              ) : (
                <>
                  {requests.length > 1 && (
                    <select
                      value={activeRequest.id}
                      onChange={(e) => setSelectedRequestId(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-900"
                    >
                      {requests.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title} ({r.status})
                        </option>
                      ))}
                    </select>
                  )}

                  {/* Request Summary & Cancel / Reallocate Actions */}
                  <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-zinc-500">
                          {getCategoryName(activeRequest.category)}
                        </p>
                        <h2 className="text-base font-bold text-zinc-950">
                          {activeRequest.title}
                        </h2>
                      </div>
                      <StatusBadge status={activeRequest.status} />
                    </div>

                    <p className="text-xs text-zinc-600">{activeRequest.description}</p>

                    {activeRequest.media.length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        {activeRequest.media.map((m) =>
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

                    {/* Released by vendor prompt */}
                    {activeRequest.status === "VENDOR_RELEASED" && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs space-y-2">
                        <p className="font-bold text-amber-950">
                          Released by {activeRequest.lastVendorRelease?.vendorName}
                        </p>
                        <p className="text-amber-900">
                          Reason: {activeRequest.lastVendorRelease?.reason}
                        </p>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReallocate(activeRequest.id)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-950 py-2 text-xs font-semibold text-white"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Re-allocate to Nearby Professionals
                        </button>
                      </div>
                    )}

                    {activeRequest.status === "NO_VENDOR_AVAILABLE" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReallocate(activeRequest.id)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-950 py-2 text-xs font-semibold text-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Retry Matching Nearby Vendors
                      </button>
                    )}

                    {!["COMPLETED", "CANCELLED"].includes(activeRequest.status) && (
                      <div className="flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
                        {assignedVendor &&
                          ["ACCEPTED", "CONSULTATION"].includes(activeRequest.status) &&
                          !activeRequest.homeVisitRequested && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleRequestHomeVisit(activeRequest.id)
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-50"
                            >
                              <Home className="h-3.5 w-3.5" />
                              Request Home Visit
                            </button>
                          )}

                        <button
                          type="button"
                          onClick={() => setCancelTargetId(activeRequest.id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancel Request
                        </button>
                      </div>
                    )}

                    {activeRequest.cancellation && (
                      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700">
                        <p className="font-semibold">
                          Cancelled by {activeRequest.cancellation.cancelledByName}
                        </p>
                        <p className="mt-0.5">Reason: {activeRequest.cancellation.reason}</p>
                      </div>
                    )}
                  </div>

                  {/* Priority Window / Allocation Status */}
                  {activeRequest.allocations.length > 0 &&
                    ["VENDOR_NOTIFIED", "OPEN_POOL"].includes(activeRequest.status) && (
                      <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-950">
                            <Clock className="h-4 w-4 text-orange-600" />
                            {activeRequest.allocationMode === "OPEN_POOL"
                              ? "Open to All Eligible Professionals"
                              : "5-Second Priority Dispatch"}
                          </span>
                        </div>
                        {activeRequest.allocations.map((a) => {
                          const remSec = a.windowEndsAt
                            ? Math.max(
                                0,
                                Math.ceil((Date.parse(a.windowEndsAt) - nowMs) / 1000)
                              )
                            : 0;
                          return (
                            <div
                              key={a.id}
                              className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
                            >
                              <div>
                                <p className="font-semibold text-zinc-950">
                                  #{a.rank} {a.vendorName} · {a.distanceKm} km
                                </p>
                                <p className="text-[11px] text-zinc-500">{a.shopName}</p>
                              </div>
                              <span
                                className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                                  a.status === "PRIORITY_ACTIVE"
                                    ? "bg-orange-100 text-orange-800"
                                    : a.status === "REJECTED"
                                      ? "bg-rose-100 text-rose-800"
                                      : "bg-zinc-200 text-zinc-700"
                                }`}
                              >
                                {a.status === "PRIORITY_ACTIVE"
                                  ? `00:0${remSec}`
                                  : a.status}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                  {/* Assigned Vendor + Real WebRTC Consultation */}
                  {assignedVendor && !["COMPLETED", "CANCELLED"].includes(activeRequest.status) && (
                    <>
                      <div className="rounded-xl border border-emerald-200 bg-white p-4 text-xs">
                        <p className="text-[11px] font-bold uppercase text-emerald-700">
                          Assigned Professional
                        </p>
                        <p className="mt-1 text-sm font-bold text-zinc-950">
                          {assignedVendor.fullName} · {assignedVendor.shopName}
                        </p>
                        <p className="mt-0.5 text-zinc-600">
                          {assignedVendor.location.areaName}
                          {assignedVendor.ratingAverage
                            ? ` · ${assignedVendor.ratingAverage}/5 rating`
                            : ""}
                        </p>
                      </div>

                      <WebRTCConsultation
                        request={activeRequest}
                        role="customer"
                        counterpartyName={`${assignedVendor.fullName} (${assignedVendor.shopName})`}
                        onRefresh={loadData}
                      />
                    </>
                  )}

                  {/* Quote Negotiation */}
                  {assignedVendor && (
                    <QuoteNegotiationPanel
                      request={activeRequest}
                      role="customer"
                      onRefresh={loadData}
                    />
                  )}

                  {/* Review after Completion */}
                  {activeRequest.status === "COMPLETED" && !activeRequest.review && (
                    <form
                      onSubmit={(e) => void handleSubmitReview(e, activeRequest.id)}
                      className="rounded-xl border border-emerald-200 bg-white p-4 space-y-3"
                    >
                      <h3 className="text-sm font-bold text-zinc-950">
                        Rate Service Quality
                      </h3>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatingStars(star)}
                            className="p-1"
                          >
                            <Star
                              className={`h-6 w-6 ${
                                star <= ratingStars
                                  ? "fill-amber-400 text-amber-500"
                                  : "text-zinc-300"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={ratingComment}
                        onChange={(e) => setRatingComment(e.target.value)}
                        placeholder="Share feedback on this repair..."
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-lg bg-zinc-950 py-2.5 text-xs font-semibold text-white"
                      >
                        Submit Review
                      </button>
                    </form>
                  )}

                  {activeRequest.review && (
                    <div className="rounded-xl border border-zinc-200 bg-white p-4 text-xs">
                      <p className="font-bold text-zinc-950">
                        Your Review: {activeRequest.review.rating} / 5
                      </p>
                      <p className="mt-1 text-zinc-600">{activeRequest.review.comment}</p>
                    </div>
                  )}

                  {/* 13-stage Order Progress */}
                  <OrderTimeline request={activeRequest} />

                  {/* Real Leaflet Map */}
                  <InteractiveMap
                    centerLat={activeRequest.location.lat}
                    centerLng={activeRequest.location.lng}
                    primaryLabel="Your Location"
                    vendors={
                      assignedVendor
                        ? [assignedVendor]
                        : vendors.filter((v) =>
                            activeRequest.allocations.some((a) => a.vendorId === v.id)
                          )
                    }
                    allocations={activeRequest.allocations}
                    acceptedVendorId={activeRequest.acceptedVendorId}
                    heightClass="h-56"
                  />
                </>
              )}
            </div>
          )}

          {/* TAB: HISTORY */}
          {tab === "history" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-zinc-950">
                Order History ({requests.length})
              </h2>
              {requests.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-xs text-zinc-500">
                  You have no past or active service orders yet.
                </div>
              ) : (
                requests.map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => {
                      setSelectedRequestId(req.id);
                      setTab("track");
                    }}
                    className="w-full rounded-xl border border-zinc-200 bg-white p-3.5 text-left hover:border-zinc-950"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-zinc-950 truncate">
                        {req.title}
                      </p>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="mt-1 text-xs text-zinc-600">
                      {getCategoryName(req.category)} · {req.location.areaName}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-zinc-400">
                      {new Date(req.createdAt).toLocaleString("en-IN")}
                    </p>
                  </button>
                ))
              )}
            </div>
          )}
        </main>

        {/* Cancel Confirmation Modal */}
        {cancelTargetReq && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <form
              onSubmit={handleCancelSubmit}
              className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-5 space-y-4 shadow-xl"
            >
              <h3 className="text-base font-bold text-zinc-950">
                Are you sure you want to cancel this service request?
              </h3>
              <p className="text-xs text-zinc-600">
                Cancelling will stop vendor allocation and notify any assigned professional.
              </p>

              {cancelTargetReq.status === "IN_PROGRESS" && (
                <label className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900">
                  <input
                    type="checkbox"
                    required
                    checked={confirmInProgress}
                    onChange={(e) => setConfirmInProgress(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Repair work is already in progress. Confirm you still want to cancel this request.
                  </span>
                </label>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700">
                  Cancellation Reason (optional)
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Issue resolved / rescheduling"
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setCancelTargetId(null);
                    setCancelReason("");
                    setConfirmInProgress(false);
                  }}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700"
                >
                  Keep Request
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Confirm Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Bottom Mobile Nav */}
        <nav className="fixed bottom-0 left-0 right-0 sm:sticky z-30 border-t border-zinc-200 bg-white">
          <div className="mx-auto grid max-w-lg grid-cols-5 text-[10px] font-semibold">
            {[
              { id: "home" as Tab, label: "Home", icon: Home },
              { id: "discover" as Tab, label: "Nearby", icon: Compass },
              { id: "report" as Tab, label: "Report", icon: PlusCircle },
              { id: "track" as Tab, label: "Track", icon: Wrench },
              { id: "history" as Tab, label: "History", icon: History },
            ].map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 ${
                    active ? "text-orange-600" : "text-zinc-500 hover:text-zinc-950"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

export default function CustomerPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-zinc-500">Loading...</div>}>
      <CustomerAppContent />
    </Suspense>
  );
}
