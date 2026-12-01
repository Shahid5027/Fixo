import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuth(["customer", "vendor", "admin"]);
  // Allow public geocode during registration as well, or check query safely
  void auth;

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();
  const lat = searchParams.get("lat");
  const lng = searchParams.get("lng");

  try {
    if (query) {
      if (query.length < 2 || query.length > 160) {
        return NextResponse.json({ results: [] });
      }
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(query)}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent": "FixoMarketplace/2.0 (contact@fixo.local)",
          Accept: "application/json",
        },
      });
      if (!res.ok) {
        return NextResponse.json({ results: [], unavailable: true });
      }
      const data = (await res.json()) as Array<{
        display_name: string;
        lat: string;
        lon: string;
        address?: {
          suburb?: string;
          neighbourhood?: string;
          city_district?: string;
          city?: string;
          town?: string;
        };
      }>;
      const results = data.map((item) => ({
        displayName: item.display_name,
        areaName:
          item.address?.suburb ||
          item.address?.neighbourhood ||
          item.address?.city_district ||
          item.address?.city ||
          item.address?.town ||
          "Selected Area",
        lat: Number(item.lat),
        lng: Number(item.lon),
      }));
      return NextResponse.json({ results });
    }

    if (lat && lng) {
      const latNum = Number(lat);
      const lngNum = Number(lng);
      if (Number.isNaN(latNum) || Number.isNaN(lngNum)) {
        return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
      }
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latNum}&lon=${lngNum}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent": "FixoMarketplace/2.0 (contact@fixo.local)",
          Accept: "application/json",
        },
      });
      if (!res.ok) {
        return NextResponse.json({
          displayName: `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`,
          areaName: "Pinned Location",
          unavailable: true,
        });
      }
      const item = (await res.json()) as {
        display_name?: string;
        address?: {
          suburb?: string;
          neighbourhood?: string;
          city_district?: string;
          city?: string;
          town?: string;
        };
      };
      return NextResponse.json({
        displayName:
          item.display_name || `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`,
        areaName:
          item.address?.suburb ||
          item.address?.neighbourhood ||
          item.address?.city_district ||
          item.address?.city ||
          item.address?.town ||
          "Pinned Location",
      });
    }

    return NextResponse.json({ error: "Provide q or lat/lng" }, { status: 400 });
  } catch {
    return NextResponse.json({ results: [], unavailable: true });
  }
}
