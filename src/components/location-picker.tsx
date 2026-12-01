"use client";

import React, { useState } from "react";
import { Crosshair, Loader2, MapPin, Search } from "lucide-react";
import { InteractiveMap } from "@/components/interactive-map";

export interface SelectedLocationValue {
  areaName: string;
  address: string;
  lat: number;
  lng: number;
  source: "GPS" | "MAP_PIN" | "MANUAL";
}

interface LocationPickerProps {
  value: SelectedLocationValue;
  onChange: (next: SelectedLocationValue) => void;
  heightClass?: string;
}

interface GeocodeSuggestion {
  displayName: string;
  areaName: string;
  lat: number;
  lng: number;
}

export function LocationPicker({
  value,
  onChange,
  heightClass = "h-60",
}: LocationPickerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  async function handleSearchAddress(e: React.FormEvent) {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    setStatusNote(null);
    try {
      const res = await fetch(
        `/api/geocode?q=${encodeURIComponent(searchQuery.trim())}`
      );
      const data = await res.json();
      setSuggestions(data.results ?? []);
      if ((data.results ?? []).length === 0) {
        setStatusNote(
          data.unavailable
            ? "Geocoding service temporarily unavailable. Drag the map pin or enter address manually."
            : "No matching addresses found. Try a broader locality or drag the map pin."
        );
      }
    } catch {
      setStatusNote("Could not reach address search. Enter address manually or drag pin.");
    } finally {
      setSearching(false);
    }
  }

  function handleSelectSuggestion(s: GeocodeSuggestion) {
    setSuggestions([]);
    setStatusNote(`Pinned: ${s.areaName}`);
    onChange({
      areaName: s.areaName,
      address: s.displayName,
      lat: s.lat,
      lng: s.lng,
      source: "MAP_PIN",
    });
  }

  function handleDetectGps() {
    if (!navigator.geolocation) {
      setStatusNote("Browser geolocation is not supported on this device.");
      return;
    }
    setGpsBusy(true);
    setStatusNote("Requesting device GPS permission...");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        let areaName = value.areaName || "Current Location";
        let address = `${lat}, ${lng}`;
        try {
          const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
          if (res.ok) {
            const rev = await res.json();
            if (rev.areaName) areaName = rev.areaName;
            if (rev.displayName) address = rev.displayName;
          }
        } catch {
          // Keep raw coordinates if reverse geocode fails
        }
        onChange({
          areaName,
          address,
          lat,
          lng,
          source: "GPS",
        });
        setStatusNote("GPS coordinates detected from browser.");
        setGpsBusy(false);
      },
      (err) => {
        setGpsBusy(false);
        setStatusNote(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Search your address or click/drag the map pin manually."
            : "Unable to acquire GPS fix. Search your address or use the map pin."
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function handlePinMove(lat: number, lng: number) {
    let areaName = value.areaName;
    let address = value.address;
    onChange({ ...value, lat, lng, source: "MAP_PIN" });
    try {
      const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
      if (res.ok) {
        const rev = await res.json();
        if (rev.areaName) areaName = rev.areaName;
        if (rev.displayName) address = rev.displayName;
        onChange({ areaName, address, lat, lng, source: "MAP_PIN" });
      }
    } catch {
      // Keep coordinates updated even if reverse geocode fails
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={gpsBusy}
          onClick={handleDetectGps}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-50 disabled:opacity-50"
        >
          {gpsBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Crosshair className="h-3.5 w-3.5 text-orange-600" />
          )}
          Detect Current GPS
        </button>

        <form onSubmit={handleSearchAddress} className="flex flex-1 min-w-52 gap-1.5">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search street, area, or city..."
              className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-zinc-900 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-lg bg-zinc-950 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {searching ? "..." : "Search"}
          </button>
        </form>
      </div>

      {suggestions.length > 0 && (
        <div className="rounded-lg border border-zinc-200 bg-white divide-y divide-zinc-100 max-h-44 overflow-y-auto">
          {suggestions.map((s, idx) => (
            <button
              key={`${s.lat}-${s.lng}-${idx}`}
              type="button"
              onClick={() => handleSelectSuggestion(s)}
              className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs hover:bg-zinc-50"
            >
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600" />
              <span className="text-zinc-800">{s.displayName}</span>
            </button>
          ))}
        </div>
      )}

      {statusNote && (
        <p className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-[11px] text-zinc-600">
          {statusNote}
        </p>
      )}

      <InteractiveMap
        centerLat={value.lat}
        centerLng={value.lng}
        primaryLabel={value.areaName || "Selected Pin"}
        interactivePin
        onPinMove={(lat, lng) => void handlePinMove(lat, lng)}
        heightClass={heightClass}
      />

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label className="block text-[11px] font-semibold text-zinc-700">
            Area / Locality
          </label>
          <input
            type="text"
            required
            value={value.areaName}
            onChange={(e) =>
              onChange({ ...value, areaName: e.target.value, source: "MANUAL" })
            }
            placeholder="e.g. Koramangala 4th Block"
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-zinc-700">
            Full Street / Door Address
          </label>
          <input
            type="text"
            required
            value={value.address}
            onChange={(e) =>
              onChange({ ...value, address: e.target.value, source: "MANUAL" })
            }
            placeholder="Flat/House No, Street, Landmark"
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
