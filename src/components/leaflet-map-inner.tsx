"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { calculateDistanceKm } from "@/lib/bengaluru";
import { getCategoryName } from "@/lib/categories";
import { ServiceCategoryId, VendorAllocation } from "@/types/fixo";

export interface MapVendorPin {
  id: string;
  fullName: string;
  shopName: string;
  categories: ServiceCategoryId[];
  isOnline: boolean;
  approvalStatus: string;
  ratingAverage?: number;
  location: {
    areaName: string;
    address: string;
    lat: number;
    lng: number;
  };
}

export interface LeafletMapProps {
  centerLat: number;
  centerLng: number;
  primaryLabel?: string;
  vendors?: MapVendorPin[];
  allocations?: VendorAllocation[];
  acceptedVendorId?: string | null;
  interactivePin?: boolean;
  onPinMove?: (lat: number, lng: number) => void;
  heightClass?: string;
}

function createPinIcon(color: string, label: string) {
  return L.divIcon({
    className: "fixo-leaflet-pin",
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="background:${color};color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;white-space:nowrap;border:1.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.3);">${label}</div>
      <div style="width:10px;height:10px;border-radius:9999px;background:${color};border:2px solid #fff;margin-top:2px;box-shadow:0 1px 3px rgba(0,0,0,0.4);"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export default function LeafletMapInner({
  centerLat,
  centerLng,
  primaryLabel = "Service Location",
  vendors = [],
  allocations = [],
  acceptedVendorId,
  interactivePin = false,
  onPinMove,
  heightClass = "h-72",
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onPinMoveRef = useRef(onPinMove);

  useEffect(() => {
    onPinMoveRef.current = onPinMove;
  }, [onPinMove]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Primary pin (customer or shop being edited)
    const primaryMarker = L.marker([centerLat, centerLng], {
      draggable: interactivePin,
      icon: createPinIcon("#09090B", primaryLabel),
    }).addTo(group);

    if (interactivePin) {
      primaryMarker.on("dragend", () => {
        const pos = primaryMarker.getLatLng();
        onPinMoveRef.current?.(
          Number(pos.lat.toFixed(6)),
          Number(pos.lng.toFixed(6))
        );
      });

      map.off("click");
      map.on("click", (e: L.LeafletMouseEvent) => {
        onPinMoveRef.current?.(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      });
    } else {
      map.off("click");
    }

    const bounds = L.latLngBounds([[centerLat, centerLng]]);

    for (const v of vendors) {
      const isAssigned = v.id === acceptedVendorId;
      const alloc = allocations.find((a) => a.vendorId === v.id);
      const dist =
        alloc?.distanceKm ??
        calculateDistanceKm(centerLat, centerLng, v.location.lat, v.location.lng);

      const color = isAssigned
        ? "#059669"
        : alloc?.status === "PRIORITY_ACTIVE"
          ? "#EA580C"
          : "#3F3F46";

      const badge = isAssigned
        ? `${v.fullName} (${dist} km)`
        : alloc
          ? `#${alloc.rank} ${v.fullName} (${dist} km)`
          : `${v.shopName} (${dist} km)`;

      const marker = L.marker([v.location.lat, v.location.lng], {
        icon: createPinIcon(color, badge),
      }).addTo(group);

      marker.bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;">
          <strong>${v.shopName}</strong><br/>
          ${v.fullName} &middot; ${dist} km away<br/>
          ${v.location.areaName}<br/>
          Skills: ${v.categories.map(getCategoryName).join(", ")}
        </div>`
      );

      if (isAssigned || alloc) {
        L.polyline(
          [
            [centerLat, centerLng],
            [v.location.lat, v.location.lng],
          ],
          {
            color: isAssigned ? "#059669" : "#EA580C",
            weight: isAssigned ? 3 : 1.5,
            dashArray: isAssigned ? undefined : "5, 6",
            opacity: 0.85,
          }
        ).addTo(group);
      }

      bounds.extend([v.location.lat, v.location.lng]);
    }

    if (vendors.length > 0 && !interactivePin) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else {
      map.setView([centerLat, centerLng], map.getZoom());
    }
  }, [
    centerLat,
    centerLng,
    primaryLabel,
    vendors,
    allocations,
    acceptedVendorId,
    interactivePin,
  ]);

  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-white px-3 py-2 text-[11px] text-zinc-500">
        <span>
          OpenStreetMap · {centerLat.toFixed(5)}, {centerLng.toFixed(5)}
        </span>
        <span>
          {interactivePin
            ? "Click map or drag pin to adjust exact coordinates"
            : "Saved shop & customer coordinates (static unless live tracking enabled)"}
        </span>
      </div>
    </div>
  );
}
