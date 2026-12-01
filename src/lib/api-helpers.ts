import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { getDb } from "@/lib/store";
import { FixoDatabase, User, UserRole, VendorProfile } from "@/types/fixo";

export interface AuthContext {
  db: FixoDatabase;
  user: User;
  vendorProfile: VendorProfile | null;
}

export async function requireAuth(
  allowedRoles?: UserRole[]
): Promise<{ ok: true; ctx: AuthContext } | { ok: false; response: NextResponse }> {
  const session = await getSessionPayload();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }

  const db = await getDb();
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Session user not found" }, { status: 401 }),
    };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Access denied. Required role: ${allowedRoles.join(" or ")}` },
        { status: 403 }
      ),
    };
  }

  const vendorProfile =
    user.role === "vendor"
      ? db.vendorProfiles.find((v) => v.userId === user.id) ?? null
      : null;

  return { ok: true, ctx: { db, user, vendorProfile } };
}

export function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}
