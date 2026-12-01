"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Ban,
  CheckCircle2,
  ClipboardList,
  LogOut,
  ShieldCheck,
  Store,
  Users,
  XCircle,
} from "lucide-react";
import { FixoLogo } from "@/components/fixo-logo";
import { InteractiveMap } from "@/components/interactive-map";
import { StatusBadge } from "@/components/status-badge";
import { getCategoryName } from "@/lib/categories";
import { useFixoSync } from "@/lib/use-fixo-sync";
import {
  ActivityLog,
  CustomerProfile,
  PublicUser,
  ServiceRequest,
  VendorProfile,
} from "@/types/fixo";

interface AdminOverviewData {
  metrics: {
    totalRegisteredVendors: number;
    approvedVendors: number;
    pendingVendorApprovals: number;
    onlineVendors: number;
    registeredCustomers: number;
    totalServiceRequests: number;
    activeRequests: number;
    completedJobs: number;
    cancelledRequests: number;
    rejectedAttempts: number;
    noVendorAvailableCount: number;
  };
  categoryDistribution: Array<{ categoryId: string; name: string; count: number }>;
  vendors: VendorProfile[];
  customers: Array<PublicUser & { profile: CustomerProfile | null }>;
  requests: ServiceRequest[];
  activityLogs: ActivityLog[];
}

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [hasAdminAccount, setHasAdminAccount] = useState(true);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [tab, setTab] = useState<"overview" | "vendors" | "requests" | "customers" | "logs">(
    "overview"
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // First-time Admin setup state (only available when zero admin accounts exist)
  const [setupName, setSetupName] = useState("");
  const [setupEmail, setSetupEmail] = useState("");
  const [setupPassword, setSetupPassword] = useState("");
  const [setupError, setSetupError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const sessionRes = await fetch("/api/auth/session", { cache: "no-store" });
      const sessionData = await sessionRes.json();
      setHasAdminAccount(Boolean(sessionData.hasAdminAccount));

      if (!sessionData.user || sessionData.user.role !== "admin") {
        setUser(sessionData.user ?? null);
        setOverview(null);
        setLoading(false);
        return;
      }

      setUser(sessionData.user);
      const ovRes = await fetch("/api/admin/overview", { cache: "no-store" });
      if (ovRes.ok) {
        const ovData = await ovRes.json();
        setOverview(ovData);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const { syncMode, supabaseStatus, geminiConfigured, connected } = useFixoSync(loadData);

  async function handleLogout() {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/login");
  }

  async function handleAdminSetup(e: React.FormEvent) {
    e.preventDefault();
    setSetupError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/admin-setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: setupName,
          email: setupEmail,
          password: setupPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSetupError(data.error || "Failed to initialize admin");
        return;
      }
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleVendorUpdate(
    vendorId: string,
    payload: { approvalStatus?: "APPROVED" | "REJECTED" | "PENDING"; isSuspended?: boolean }
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/vendors/${vendorId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setNotice("Vendor status updated.");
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
        <div className="grid grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-zinc-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!user || user.role !== "admin" || !overview) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] px-4">
        <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6">
          <FixoLogo subtitle="OPERATIONS ADMIN" />

          {!hasAdminAccount ? (
            <form onSubmit={handleAdminSetup} className="mt-5 space-y-4">
              <div>
                <h1 className="text-lg font-bold text-zinc-950">
                  Initialize Administrator Account
                </h1>
                <p className="mt-1 text-xs text-zinc-600">
                  No administrator exists yet. Create the primary administrator account (this option locks once created).
                </p>
              </div>
              {setupError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {setupError}
                </div>
              )}
              <input
                type="text"
                required
                value={setupName}
                onChange={(e) => setSetupName(e.target.value)}
                placeholder="Administrator Name"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                value={setupEmail}
                onChange={(e) => setSetupEmail(e.target.value)}
                placeholder="admin@company.com"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                placeholder="Password (min 8 chars)"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-zinc-950 py-2.5 text-sm font-semibold text-white"
              >
                Create Admin Account
              </button>
            </form>
          ) : (
            <div className="mt-4 text-center">
              <h1 className="text-lg font-bold text-zinc-950">
                Administrator Sign-In Required
              </h1>
              <p className="mt-1.5 text-xs text-zinc-600">
                Sign in with an administrator account to manage vendor approvals and platform activity.
              </p>
              <div className="mt-5 flex flex-col gap-2">
                <Link
                  href="/login?next=/admin"
                  className="rounded-lg bg-zinc-950 py-2.5 text-sm font-semibold text-white"
                >
                  Sign In
                </Link>
                <Link
                  href="/"
                  className="rounded-lg border border-zinc-300 py-2 text-xs font-semibold text-zinc-700"
                >
                  Back to Home
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const { metrics } = overview;
  const maxCatCount = Math.max(1, ...overview.categoryDistribution.map((c) => c.count));
  const mapCenter = overview.requests[0]?.location ??
    overview.vendors[0]?.location ?? { lat: 12.9716, lng: 77.5946 };

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/">
              <FixoLogo size="sm" subtitle="ADMIN OPERATIONS" />
            </Link>
            <span className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {syncMode === "SUPABASE" ? "Supabase Sync" : "Shared Server Sync"}
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
              {geminiConfigured ? "Gemini 2.5 AI Active" : "Rule-Based Triage"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-600">{user.name}</span>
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
        {supabaseStatus === "SCHEMA_MISSING" && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <strong>Supabase API keys detected, schema pending:</strong> Execute{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
              supabase/schema.sql
            </code>{" "}
            in your Supabase SQL Editor to enable cloud database persistence.
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
            {notice}
          </div>
        )}

        {/* Real Platform Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { label: "Total Vendors", value: metrics.totalRegisteredVendors },
            { label: "Approved", value: metrics.approvedVendors },
            { label: "Pending", value: metrics.pendingVendorApprovals },
            { label: "Customers", value: metrics.registeredCustomers },
            { label: "Total Orders", value: metrics.totalServiceRequests },
            { label: "Active Orders", value: metrics.activeRequests },
            { label: "Completed", value: metrics.completedJobs },
            { label: "Cancelled", value: metrics.cancelledRequests },
          ].map((m) => (
            <div
              key={m.label}
              className="rounded-xl border border-zinc-200 bg-white p-3.5"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                {m.label}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-zinc-950">
                {m.value}
              </p>
            </div>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-3">
          {[
            { id: "overview" as const, label: "Overview & Map", icon: Activity },
            {
              id: "vendors" as const,
              label: `Vendors (${overview.vendors.length})`,
              icon: Store,
            },
            {
              id: "requests" as const,
              label: `Orders (${overview.requests.length})`,
              icon: ClipboardList,
            },
            {
              id: "customers" as const,
              label: `Customers (${overview.customers.length})`,
              icon: Users,
            },
            { id: "logs" as const, label: "Activity Log", icon: ShieldCheck },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-zinc-950 text-white"
                  : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          ))}
        </div>

        {/* OVERVIEW */}
        {tab === "overview" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <InteractiveMap
                centerLat={mapCenter.lat}
                centerLng={mapCenter.lng}
                primaryLabel={
                  overview.requests[0]
                    ? `Latest Order (${overview.requests[0].location.areaName})`
                    : "City Center"
                }
                vendors={overview.vendors}
                allocations={overview.requests[0]?.allocations ?? []}
                acceptedVendorId={overview.requests[0]?.acceptedVendorId}
                heightClass="h-80"
              />
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl border border-zinc-200 bg-white p-5">
                <h2 className="text-sm font-bold text-zinc-950">
                  Category Request Distribution
                </h2>
                <div className="mt-4 space-y-3">
                  {overview.categoryDistribution.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      No service requests have been submitted yet.
                    </p>
                  ) : (
                    overview.categoryDistribution.map((cat) => (
                      <div key={cat.categoryId}>
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-zinc-800">{cat.name}</span>
                          <span className="font-mono font-bold text-zinc-950">
                            {cat.count}
                          </span>
                        </div>
                        <div className="mt-1 h-2 w-full rounded-full bg-zinc-100">
                          <div
                            className="h-2 rounded-full bg-orange-600"
                            style={{ width: `${(cat.count / maxCatCount) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5">
                <h2 className="text-sm font-bold text-zinc-950">Recent Events</h2>
                <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
                  {overview.activityLogs.length === 0 ? (
                    <p className="text-xs text-zinc-500">No events recorded yet.</p>
                  ) : (
                    overview.activityLogs.slice(0, 8).map((log) => (
                      <div
                        key={log.id}
                        className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs"
                      >
                        <p className="font-semibold text-zinc-900">{log.message}</p>
                        <p className="mt-0.5 text-[10px] text-zinc-500">
                          {log.actorName} ·{" "}
                          {new Date(log.createdAt).toLocaleString("en-IN")}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VENDORS */}
        {tab === "vendors" && (
          <div className="rounded-xl border border-zinc-200 bg-white overflow-x-auto">
            {overview.vendors.length === 0 ? (
              <p className="p-8 text-center text-xs text-zinc-500">
                No service providers registered yet.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-bold uppercase text-zinc-600">
                  <tr>
                    <th className="px-4 py-3">Vendor &amp; Shop</th>
                    <th className="px-4 py-3">Categories</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Approval</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {overview.vendors.map((v) => (
                    <tr key={v.id} className="hover:bg-zinc-50">
                      <td className="px-4 py-3">
                        <p className="font-bold text-zinc-950">{v.fullName}</p>
                        <p className="text-[11px] text-zinc-500">
                          {v.shopName} · {v.yearsExperience} yrs · cap {v.maxActiveJobs}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {v.categories.map(getCategoryName).join(", ")}
                      </td>
                      <td className="px-4 py-3">{v.location.areaName}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            v.isSuspended
                              ? "bg-rose-100 text-rose-800"
                              : v.isOnline
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-zinc-200 text-zinc-700"
                          }`}
                        >
                          {v.isSuspended ? "Suspended" : v.isOnline ? "Online" : "Offline"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            v.approvalStatus === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800"
                              : v.approvalStatus === "PENDING"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {v.approvalStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy || v.approvalStatus === "APPROVED"}
                            onClick={() =>
                              void handleVendorUpdate(v.id, { approvalStatus: "APPROVED" })
                            }
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy || v.approvalStatus === "REJECTED"}
                            onClick={() =>
                              void handleVendorUpdate(v.id, { approvalStatus: "REJECTED" })
                            }
                            className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                          >
                            <XCircle className="h-3 w-3" />
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleVendorUpdate(v.id, {
                                isSuspended: !v.isSuspended,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                          >
                            <Ban className="h-3 w-3" />
                            {v.isSuspended ? "Unsuspend" : "Suspend"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* REQUESTS */}
        {tab === "requests" && (
          <div className="space-y-3">
            {overview.requests.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-xs text-zinc-500">
                No service requests submitted yet.
              </div>
            ) : (
              overview.requests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-zinc-950">{req.title}</p>
                      <p className="text-xs text-zinc-500">
                        {req.customerName} · {getCategoryName(req.category)} ·{" "}
                        {req.location.areaName}
                      </p>
                    </div>
                    <StatusBadge status={req.status} />
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {req.allocations.map((a) => (
                      <span
                        key={a.id}
                        className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5"
                      >
                        #{a.rank} {a.vendorName} ({a.distanceKm} km):{" "}
                        <strong>{a.status}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* CUSTOMERS */}
        {tab === "customers" && (
          <div className="rounded-xl border border-zinc-200 bg-white overflow-x-auto">
            {overview.customers.length === 0 ? (
              <p className="p-8 text-center text-xs text-zinc-500">
                No customers registered yet.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-bold uppercase text-zinc-600">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Primary Location</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {overview.customers.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-bold text-zinc-950">{c.name}</td>
                      <td className="px-4 py-3 font-mono">{c.email}</td>
                      <td className="px-4 py-3">{c.phone}</td>
                      <td className="px-4 py-3">
                        {c.profile?.defaultArea || "Not set"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* ACTIVITY LOGS */}
        {tab === "logs" && (
          <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2">
            {overview.activityLogs.length === 0 ? (
              <p className="p-4 text-center text-xs text-zinc-500">
                No platform events logged yet.
              </p>
            ) : (
              overview.activityLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono text-[10px] font-bold text-orange-700 mr-2">
                      [{log.eventType}]
                    </span>
                    <span className="font-medium text-zinc-900">{log.message}</span>
                  </div>
                  <span className="text-[11px] text-zinc-500">
                    {new Date(log.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
