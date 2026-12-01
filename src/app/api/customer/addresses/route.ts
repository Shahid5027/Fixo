import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/api-helpers";
import { mutateDb } from "@/lib/store";

const AddAddressSchema = z.object({
  label: z.string().min(1).max(40),
  areaName: z.string().min(2).max(100),
  address: z.string().min(4).max(240),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  source: z.enum(["GPS", "MAP_PIN", "MANUAL"]).default("MAP_PIN"),
  setDefault: z.boolean().default(true),
});

export async function POST(request: Request) {
  const auth = await requireAuth(["customer"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = AddAddressSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid address payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const outcome = await mutateDb("ADDRESS_SAVED", (db) => {
      const profile = db.customerProfiles.find((c) => c.userId === auth.ctx.user.id);
      if (!profile) {
        return { error: "Customer profile not found", status: 404 as const };
      }

      if (data.setDefault) {
        for (const addr of profile.savedAddresses) {
          addr.isDefault = false;
        }
        profile.defaultArea = data.areaName.trim();
        profile.defaultAddress = data.address.trim();
        profile.lat = data.lat;
        profile.lng = data.lng;
      }

      const newAddr = {
        id: `addr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: data.label.trim(),
        areaName: data.areaName.trim(),
        address: data.address.trim(),
        lat: data.lat,
        lng: data.lng,
        isDefault: data.setDefault,
        source: data.source,
      };
      profile.savedAddresses.unshift(newAddr);

      return { profile, address: newAddr };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save address" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAuth(["customer"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const addressId = searchParams.get("id");
  if (!addressId) {
    return NextResponse.json({ error: "Address id required" }, { status: 400 });
  }

  const outcome = await mutateDb("ADDRESS_DELETED", (db) => {
    const profile = db.customerProfiles.find((c) => c.userId === auth.ctx.user.id);
    if (!profile) return { error: "Profile not found", status: 404 as const };
    profile.savedAddresses = profile.savedAddresses.filter((a) => a.id !== addressId);
    return { profile };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }
  return NextResponse.json(outcome);
}
