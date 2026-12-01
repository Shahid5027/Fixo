import { NextResponse } from "next/server";
import { getDb, getSyncMode, refreshSupabaseStatus } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseStatus = await refreshSupabaseStatus();
  const db = await getDb();

  return NextResponse.json({
    ok: true,
    syncMode: getSyncMode(),
    supabaseStatus,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    version: db.version,
    lastUpdatedAt: db.lastUpdatedAt,
  });
}
