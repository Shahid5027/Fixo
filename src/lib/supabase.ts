import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { FixoDatabase } from "@/types/fixo";

export type SupabaseStatus = "NOT_CONFIGURED" | "SCHEMA_MISSING" | "CONNECTED" | "ERROR";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim())
  );
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function checkSupabaseStatus(): Promise<SupabaseStatus> {
  if (!isSupabaseConfigured()) return "NOT_CONFIGURED";
  const client = getSupabaseAdminClient();
  if (!client) return "NOT_CONFIGURED";

  try {
    const { error } = await client
      .from("fixo_demo_state")
      .select("id")
      .limit(1);

    if (!error) return "CONNECTED";
    if (error.code === "PGRST205" || error.message?.includes("Could not find the table")) {
      return "SCHEMA_MISSING";
    }
    return "ERROR";
  } catch {
    return "ERROR";
  }
}

export async function loadSnapshotFromSupabase(): Promise<FixoDatabase | null> {
  const client = getSupabaseAdminClient();
  if (!client) return null;

  try {
    const { data, error } = await client
      .from("fixo_demo_state")
      .select("payload")
      .eq("id", "primary")
      .maybeSingle();

    if (error || !data?.payload) return null;
    return data.payload as FixoDatabase;
  } catch {
    return null;
  }
}

export async function saveSnapshotToSupabase(db: FixoDatabase): Promise<boolean> {
  const client = getSupabaseAdminClient();
  if (!client) return false;

  try {
    const { error } = await client.from("fixo_demo_state").upsert(
      {
        id: "primary",
        payload: db,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
    if (error) return false;

    void syncNormalizedTables(client, db);
    return true;
  } catch {
    return false;
  }
}

export async function uploadMediaToSupabaseStorage(params: {
  storagePath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<string | null> {
  const client = getSupabaseAdminClient();
  if (!client) return null;

  try {
    const { error } = await client.storage
      .from("fixo-media")
      .upload(params.storagePath, params.buffer, {
        contentType: params.contentType,
        upsert: false,
      });

    if (error) return null;
    const { data } = client.storage.from("fixo-media").getPublicUrl(params.storagePath);
    return data?.publicUrl ?? null;
  } catch {
    return null;
  }
}

async function syncNormalizedTables(
  client: SupabaseClient,
  db: FixoDatabase
): Promise<void> {
  try {
    if (db.users.length > 0) {
      await client.from("users").upsert(
        db.users.map((u) => ({
          id: u.id,
          email: u.email,
          password_hash: u.passwordHash,
          name: u.name,
          phone: u.phone,
          role: u.role,
          created_at: u.createdAt,
        })),
        { onConflict: "id" }
      );
    }

    if (db.customerProfiles.length > 0) {
      await client.from("customer_profiles").upsert(
        db.customerProfiles.map((c) => ({
          user_id: c.userId,
          default_area: c.defaultArea,
          default_address: c.defaultAddress,
          lat: c.lat,
          lng: c.lng,
        })),
        { onConflict: "user_id" }
      );
    }

    if (db.vendorProfiles.length > 0) {
      await client.from("vendor_profiles").upsert(
        db.vendorProfiles.map((v) => ({
          id: v.id,
          user_id: v.userId,
          full_name: v.fullName,
          phone: v.phone,
          shop_name: v.shopName,
          shop_photo_url: v.shopPhotoUrl,
          years_experience: v.yearsExperience,
          is_online: v.isOnline,
          is_suspended: v.isSuspended,
          max_active_jobs: v.maxActiveJobs,
          approval_status: v.approvalStatus,
          identity_verification_status: v.identityVerificationStatus,
          created_at: v.createdAt,
        })),
        { onConflict: "id" }
      );

      const catRows = db.vendorProfiles.flatMap((v) =>
        v.categories.map((cat) => ({ vendor_id: v.id, category_id: cat }))
      );
      if (catRows.length > 0) {
        await client
          .from("vendor_categories")
          .upsert(catRows, { onConflict: "vendor_id,category_id" });
      }

      await client.from("vendor_locations").upsert(
        db.vendorProfiles.map((v) => ({
          vendor_id: v.id,
          area_name: v.location.areaName,
          address: v.location.address,
          lat: v.location.lat,
          lng: v.location.lng,
          updated_at: v.location.updatedAt,
        })),
        { onConflict: "vendor_id" }
      );
    }

    if (db.requests.length > 0) {
      await client.from("service_requests").upsert(
        db.requests.map((r) => ({
          id: r.id,
          customer_id: r.customerId,
          title: r.title,
          description: r.description,
          category: r.category,
          ai_detected_category: r.aiDetectedCategory,
          status: r.status,
          allocation_mode: r.allocationMode,
          current_priority_rank: r.currentPriorityRank,
          area_name: r.location.areaName,
          address: r.location.address,
          lat: r.location.lat,
          lng: r.location.lng,
          accepted_vendor_id: r.acceptedVendorId,
          created_at: r.createdAt,
          updated_at: r.updatedAt,
        })),
        { onConflict: "id" }
      );
    }
  } catch {
    // Non-fatal mirror
  }
}
