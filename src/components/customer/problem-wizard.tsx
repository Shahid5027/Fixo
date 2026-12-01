"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Camera,
  CheckCircle2,
  Cpu,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { LocationPicker, SelectedLocationValue } from "@/components/location-picker";
import { SERVICE_CATEGORIES, getCategoryName } from "@/lib/categories";
import {
  AIDiagnosis,
  SavedAddress,
  ServiceCategoryId,
  UploadedMedia,
} from "@/types/fixo";

interface ProblemWizardProps {
  initialCategory?: ServiceCategoryId;
  defaultLocation: SelectedLocationValue;
  savedAddresses: SavedAddress[];
  onAddressSaved: () => Promise<void>;
  onCancel: () => void;
  onCreated: (requestId: string) => Promise<void>;
}

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_FILES = 5;
const ALLOWED_EXT_RE = /\.(jpe?g|png|webp|mp4|mov)$/i;

export function ProblemWizard({
  initialCategory,
  defaultLocation,
  savedAddresses,
  onAddressSaved,
  onCancel,
  onCreated,
}: ProblemWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [media, setMedia] = useState<UploadedMedia[]>([]);
  const [uploadingName, setUploadingName] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [preferredCategory, setPreferredCategory] = useState<ServiceCategoryId | undefined>(
    initialCategory
  );

  const [location, setLocation] = useState<SelectedLocationValue>(defaultLocation);
  const [saveLabel, setSaveLabel] = useState("");
  const [savingAddr, setSavingAddr] = useState(false);

  const [diagnosis, setDiagnosis] = useState<AIDiagnosis | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategoryId>(
    initialCategory ?? "electrical-services"
  );
  const [diagnosing, setDiagnosing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function uploadFileWithProgress(file: File): Promise<UploadedMedia> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append("file", file);

      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/uploads");

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          setUploadProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300 && parsed.media) {
            resolve(parsed.media as UploadedMedia);
          } else {
            reject(new Error(parsed.error || "Upload failed"));
          }
        } catch {
          reject(new Error("Invalid server response during upload"));
        }
      };

      xhr.onerror = () => reject(new Error("Network error during upload"));
      xhr.send(formData);
    });
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    if (media.length + files.length > MAX_FILES) {
      setError(`Maximum ${MAX_FILES} attachments allowed per request.`);
      return;
    }

    for (const file of files) {
      if (!ALLOWED_EXT_RE.test(file.name)) {
        setError(
          `Unsupported file "${file.name}". Allowed formats: JPEG, JPG, PNG, WEBP, MP4, MOV.`
        );
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError(
          `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(2)} MB. Maximum allowed size is 10 MB per file.`
        );
        continue;
      }

      setUploadingName(file.name);
      setUploadProgress(0);
      try {
        const uploaded = await uploadFileWithProgress(file);
        setMedia((prev) => [...prev, uploaded]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "File upload failed");
      } finally {
        setUploadingName(null);
        setUploadProgress(0);
      }
    }
  }

  async function handleSaveAddress() {
    if (!saveLabel.trim()) return;
    setSavingAddr(true);
    setError(null);
    try {
      const res = await fetch("/api/customer/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: saveLabel.trim(),
          areaName: location.areaName,
          address: location.address,
          lat: location.lat,
          lng: location.lng,
          source: location.source,
          setDefault: true,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || "Could not save address");
        return;
      }
      setSaveLabel("");
      await onAddressSaved();
    } finally {
      setSavingAddr(false);
    }
  }

  async function runDiagnosisAndAdvance() {
    setError(null);
    if (description.trim().length < 4) {
      setError("Describe the problem (at least 4 characters).");
      return;
    }
    setDiagnosing(true);
    try {
      const res = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          preferredCategory,
          media,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Diagnosis failed");
        return;
      }
      setDiagnosis(data.diagnosis);
      setSelectedCategory(data.diagnosis.detectedCategory);
      if (!title.trim()) {
        setTitle(data.diagnosis.identifiedProblem);
      }
      setStep(4);
    } catch {
      setError("Network error running AI diagnosis");
    } finally {
      setDiagnosing(false);
    }
  }

  async function submitFinalRequest() {
    if (!diagnosis) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || diagnosis.identifiedProblem,
          description: description.trim(),
          selectedCategory,
          aiDetectedCategory: diagnosis.detectedCategory,
          media,
          location,
          diagnosis,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit request");
        return;
      }
      await onCreated(data.request.id);
    } catch {
      setError("Network error submitting request");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={
              step === 1
                ? onCancel
                : () => setStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5)
            }
            className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-600 hover:text-zinc-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {step === 1 ? "Cancel" : "Back"}
          </button>
          <span className="font-mono text-xs font-semibold text-zinc-500">
            Step {step} / 5
          </span>
        </div>
        <div className="mt-2.5 grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <div
              key={s}
              className={`h-1 rounded-full ${
                s <= step ? "bg-orange-600" : "bg-zinc-200"
              }`}
            />
          ))}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        {/* STEP 1: Media Upload (Max 10 MB) */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-zinc-950">
                1. Upload Photos or Video
              </h2>
              <p className="mt-1 text-xs text-zinc-600">
                Attach up to {MAX_FILES} files (JPEG, JPG, PNG, WEBP, MP4, MOV). Maximum 10 MB per file.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-4 text-center hover:border-zinc-950 hover:bg-white transition">
                <ImagePlus className="h-5 w-5 text-zinc-800" />
                <span className="mt-2 text-xs font-semibold text-zinc-950">
                  Choose Files
                </span>
                <span className="mt-0.5 text-[11px] text-zinc-500">
                  Up to 10 MB each
                </span>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
                  onChange={(e) => void handleFileSelect(e)}
                  className="hidden"
                />
              </label>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-4 text-center hover:border-zinc-950 hover:bg-white transition">
                <Camera className="h-5 w-5 text-orange-600" />
                <span className="mt-2 text-xs font-semibold text-zinc-950">
                  Use Camera
                </span>
                <span className="mt-0.5 text-[11px] text-zinc-500">
                  Photo capture
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={(e) => void handleFileSelect(e)}
                  className="hidden"
                />
              </label>
            </div>

            {uploadingName && (
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
                <div className="flex items-center justify-between font-medium text-zinc-800">
                  <span className="truncate">Uploading {uploadingName}...</span>
                  <span className="font-mono">{uploadProgress}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-zinc-200">
                  <div
                    className="h-1.5 rounded-full bg-orange-600 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {media.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5">
                {media.map((m) => (
                  <div
                    key={m.id}
                    className="relative overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100"
                  >
                    {m.kind === "video" ? (
                      <video
                        src={m.url}
                        controls
                        className="h-32 w-full object-cover bg-black"
                      />
                    ) : (
                      <img
                        src={m.url}
                        alt={m.name}
                        className="h-32 w-full object-cover"
                      />
                    )}
                    <div className="flex items-center justify-between bg-white px-2 py-1 text-[10px] text-zinc-600 border-t border-zinc-200">
                      <span className="truncate">{m.name}</span>
                      <span className="font-mono shrink-0 ml-1">
                        {(m.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setMedia((prev) => prev.filter((x) => x.id !== m.id))
                      }
                      className="absolute right-1.5 top-1.5 rounded bg-zinc-950/80 p-1 text-white hover:bg-rose-600"
                      aria-label="Remove attachment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={uploadingName !== null}
              onClick={() => setStep(2)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              Continue to Description
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* STEP 2: Describe Problem */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-zinc-950">
                2. Describe the Problem
              </h2>
              <p className="mt-1 text-xs text-zinc-600">
                Explain the symptoms, sounds, leaks, or error messages clearly.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Issue Title (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Ceiling fan wobbling and making noise"
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Detailed Description *
              </label>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe when the problem started and what you observe..."
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Service Category (optional — AI will analyze if left blank)
              </label>
              <select
                value={preferredCategory ?? ""}
                onChange={(e) =>
                  setPreferredCategory(
                    e.target.value
                      ? (e.target.value as ServiceCategoryId)
                      : undefined
                  )
                }
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-950 focus:outline-none"
              >
                <option value="">Auto-detect via Fixo AI</option>
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (description.trim().length < 4) {
                  setError("Please describe the problem before continuing.");
                  return;
                }
                setError(null);
                setStep(3);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              Continue to Service Location
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* STEP 3: Real Location & Saved Addresses */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-zinc-950">
                3. Confirm Service Location
              </h2>
              <p className="mt-1 text-xs text-zinc-600">
                Detect GPS, search your address, or move the map pin to your exact location.
              </p>
            </div>

            {savedAddresses.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                  Saved Addresses
                </p>
                <div className="flex flex-wrap gap-2">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() =>
                        setLocation({
                          areaName: addr.areaName,
                          address: addr.address,
                          lat: addr.lat,
                          lng: addr.lng,
                          source: addr.source,
                        })
                      }
                      className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-left text-xs hover:border-zinc-950"
                    >
                      <span className="font-semibold text-zinc-900">{addr.label}</span>{" "}
                      <span className="text-zinc-500">· {addr.areaName}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <LocationPicker
              value={location}
              onChange={setLocation}
              heightClass="h-52"
            />

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={saveLabel}
                onChange={(e) => setSaveLabel(e.target.value)}
                placeholder="Save address label (e.g. Home, Office)"
                className="flex-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={savingAddr || !saveLabel.trim()}
                onClick={() => void handleSaveAddress()}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                Save
              </button>
            </div>

            <button
              type="button"
              disabled={diagnosing}
              onClick={() => void runDiagnosisAndAdvance()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-orange-600 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {diagnosing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Running AI Diagnosis...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Run AI Diagnosis
                </>
              )}
            </button>
          </div>
        )}

        {/* STEP 4: AI Diagnosis + Category Correction */}
        {step === 4 && diagnosis && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                  <Cpu className="h-3.5 w-3.5" />
                  {diagnosis.engineMode === "GEMINI_VISION"
                    ? "Gemini Vision AI Diagnosis"
                    : "Fixo AI Preliminary Diagnosis"}
                </div>
                <h2 className="mt-1.5 text-base font-bold text-zinc-950">
                  {diagnosis.identifiedProblem}
                </h2>
              </div>
              <span className="shrink-0 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-xs font-bold text-zinc-800">
                {diagnosis.confidencePercent}%
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase text-zinc-500">
                  Est. Cost
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-zinc-950">
                  ₹{diagnosis.estimatedCostMinInr}–₹{diagnosis.estimatedCostMaxInr}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase text-zinc-500">
                  Duration
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-zinc-950">
                  ~{diagnosis.estimatedDurationMinutes}m
                </p>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase text-zinc-500">
                  Severity
                </p>
                <p className="mt-0.5 text-sm font-bold text-orange-700">
                  {diagnosis.severity}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <label className="block text-xs font-bold text-zinc-900">
                Service Category (editable if correction is needed)
              </label>
              <select
                value={selectedCategory}
                onChange={(e) =>
                  setSelectedCategory(e.target.value as ServiceCategoryId)
                }
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-950"
              >
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.id === diagnosis.detectedCategory ? " (AI Detected)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-bold text-zinc-900">Possible Causes</p>
              <ul className="list-disc pl-4 text-zinc-600 space-y-0.5">
                {diagnosis.possibleCauses.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{diagnosis.disclaimer}</span>
            </div>

            <button
              type="button"
              onClick={() => setStep(5)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              Review &amp; Dispatch
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* STEP 5: Confirm */}
        {step === 5 && diagnosis && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-zinc-950">
                5. Confirm &amp; Notify Nearby Professionals
              </h2>
              <p className="mt-1 text-xs text-zinc-600">
                Eligible <strong>{getCategoryName(selectedCategory)}</strong> professionals will be notified immediately, with 5-second acceptance priority given sequentially by proximity.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Issue</span>
                <span className="font-semibold text-zinc-950 text-right">
                  {title || diagnosis.identifiedProblem}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Category</span>
                <span className="font-semibold text-orange-700">
                  {getCategoryName(selectedCategory)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">AI Estimate</span>
                <span className="font-mono font-semibold text-zinc-950">
                  ₹{diagnosis.estimatedCostMinInr}–₹{diagnosis.estimatedCostMaxInr}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Location</span>
                <span className="font-medium text-zinc-800 text-right">
                  {location.address}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Attachments</span>
                <span className="font-medium text-zinc-800">
                  {media.length} file(s)
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitFinalRequest()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-orange-600 py-3 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Dispatching to Nearby Pros...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Submit &amp; Notify Nearby Professionals
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
