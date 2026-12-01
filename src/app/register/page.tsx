"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ShieldCheck, Store, User } from "lucide-react";
import { FixoLogo } from "@/components/fixo-logo";
import { LocationPicker, SelectedLocationValue } from "@/components/location-picker";
import { SERVICE_CATEGORIES } from "@/lib/categories";
import { ServiceCategoryId } from "@/types/fixo";

export default function RegisterPage() {
  const router = useRouter();
  const [role, setRole] = useState<"customer" | "vendor">("customer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");

  // Real location coordinates via GPS / OSM Search / Map Pin
  const [location, setLocation] = useState<SelectedLocationValue>({
    areaName: "Koramangala",
    address: "Koramangala, Bengaluru",
    lat: 12.9352,
    lng: 77.6245,
    source: "MAP_PIN",
  });

  // Vendor fields
  const [shopName, setShopName] = useState("");
  const [yearsExperience, setYearsExperience] = useState(3);
  const [maxActiveJobs, setMaxActiveJobs] = useState(3);
  const [selectedCategories, setSelectedCategories] = useState<ServiceCategoryId[]>([
    "electrical-services",
  ]);
  const [shopPhotoUrl, setShopPhotoUrl] = useState("");
  const [identityNote, setIdentityNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleCategory(catId: ServiceCategoryId) {
    setSelectedCategories((prev) =>
      prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId]
    );
  }

  function handleShopPhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Shop photograph must be an image file (JPEG, PNG, WEBP)");
      return;
    }
    if (file.size > 1.2 * 1024 * 1024) {
      setError("Shop profile thumbnail must be under 1.2 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setShopPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (role === "vendor" && selectedCategories.length === 0) {
      setError("Select at least one service category");
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        role === "customer"
          ? {
              role,
              name,
              email,
              phone,
              password,
              areaName: location.areaName,
              address: location.address,
              lat: location.lat,
              lng: location.lng,
              locationSource: location.source,
            }
          : {
              role,
              fullName: name,
              email,
              phone,
              password,
              shopName,
              areaName: location.areaName,
              shopAddress: location.address,
              lat: location.lat,
              lng: location.lng,
              shopPhotoUrl: shopPhotoUrl || undefined,
              categories: selectedCategories,
              yearsExperience: Number(yearsExperience),
              maxActiveJobs: Number(maxActiveJobs),
              identityDocumentNote: identityNote || undefined,
            };

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }

      router.push(role === "vendor" ? "/vendor" : "/customer");
      router.refresh();
    } catch {
      setError("Network error during registration");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/">
            <FixoLogo subtitle="CREATE ACCOUNT" />
          </Link>
          <Link
            href="/login"
            className="text-xs font-semibold text-zinc-700 hover:text-zinc-950"
          >
            Already have an account? Sign in
          </Link>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-6">
          <h1 className="text-xl font-bold text-zinc-950">Create your Fixo account</h1>
          <p className="mt-1 text-xs text-zinc-500">
            Choose Customer to report repair issues or Service Provider to receive nearby dispatch requests.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setRole("customer")}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold transition ${
                role === "customer"
                  ? "border-zinc-950 bg-zinc-950 text-white"
                  : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-white"
              }`}
            >
              <User className="h-4 w-4" />
              Customer
            </button>
            <button
              type="button"
              onClick={() => setRole("vendor")}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold transition ${
                role === "vendor"
                  ? "border-zinc-950 bg-zinc-950 text-white"
                  : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-white"
              }`}
            >
              <Store className="h-4 w-4" />
              Service Provider
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-950 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-950 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-950 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700">
                  Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-950 focus:outline-none"
                />
              </div>
            </div>

            {/* Real Interactive Map Location Picker */}
            <div className="border-t border-zinc-200 pt-4 space-y-2">
              <p className="text-xs font-bold text-zinc-950">
                {role === "vendor" ? "Shop Location (Map & Coordinates)" : "Primary Service Location"}
              </p>
              <LocationPicker
                value={location}
                onChange={setLocation}
                heightClass="h-56"
              />
            </div>

            {role === "vendor" && (
              <div className="space-y-4 border-t border-zinc-200 pt-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Shop / Business Name
                    </label>
                    <input
                      type="text"
                      required
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Years of Experience
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      required
                      value={yearsExperience}
                      onChange={(e) => setYearsExperience(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Max Concurrent Jobs
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      required
                      value={maxActiveJobs}
                      onChange={(e) => setMaxActiveJobs(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700">
                    Service Categories Offered
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {SERVICE_CATEGORIES.map((cat) => {
                      const active = selectedCategories.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                            active
                              ? "border-orange-600 bg-orange-50 text-orange-950"
                              : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                          }`}
                        >
                          <span className="truncate">{cat.name}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-orange-600" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Shop Photograph (optional)
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleShopPhotoUpload}
                      className="mt-1 block w-full text-xs text-zinc-600 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-950 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">
                      Business License / ID Reference (optional)
                    </label>
                    <input
                      type="text"
                      value={identityNote}
                      onChange={(e) => setIdentityNote(e.target.value)}
                      placeholder="Trade license or ID number"
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-zinc-800" />
                  <span>
                    New vendor accounts require Administrator approval before receiving customer requests.
                  </span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-orange-600 py-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              {submitting
                ? "Creating account..."
                : role === "vendor"
                  ? "Register Service Provider"
                  : "Create Customer Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
