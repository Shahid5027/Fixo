"use client";

import dynamic from "next/dynamic";
import type { LeafletMapProps, MapVendorPin } from "@/components/leaflet-map-inner";

const LeafletMapInner = dynamic(() => import("@/components/leaflet-map-inner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 w-full items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 text-xs text-zinc-500">
      Loading OpenStreetMap...
    </div>
  ),
});

export type { LeafletMapProps, MapVendorPin };
export function InteractiveMap(props: LeafletMapProps) {
  return <LeafletMapInner {...props} />;
}
