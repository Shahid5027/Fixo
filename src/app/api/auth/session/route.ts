import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getSessionPayload,
  SESSION_COOKIE_NAME,
  signSessionToken,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";
import { getDb, getSyncMode } from "@/lib/store";

export const dynamic = "force-dynamic";

const LoginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export async function GET() {
  const session = await getSessionPayload();
  const db = await getDb();

  if (!session) {
    return NextResponse.json({
      user: null,
      customerProfile: null,
      vendorProfile: null,
      notifications: [],
      syncMode: getSyncMode(),
      hasAdminAccount: db.users.some((u) => u.role === "admin"),
      version: db.version,
    });
  }

  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    return NextResponse.json({
      user: null,
      customerProfile: null,
      vendorProfile: null,
      notifications: [],
      syncMode: getSyncMode(),
      hasAdminAccount: db.users.some((u) => u.role === "admin"),
      version: db.version,
    });
  }

  const customerProfile =
    user.role === "customer"
      ? db.customerProfiles.find((c) => c.userId === user.id) ?? null
      : null;
  const vendorProfile =
    user.role === "vendor"
      ? db.vendorProfiles.find((v) => v.userId === user.id) ?? null
      : null;
  const notifications = db.notifications
    .filter((n) => n.userId === user.id)
    .slice(0, 20);

  return NextResponse.json({
    user: toPublicUser(user),
    customerProfile,
    vendorProfile,
    notifications,
    syncMode: getSyncMode(),
    hasAdminAccount: db.users.some((u) => u.role === "admin"),
    version: db.version,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid login credentials" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const token = signSessionToken({
      userId: user.id,
      role: user.role,
      iat: Date.now(),
    });

    const customerProfile =
      user.role === "customer"
        ? db.customerProfiles.find((c) => c.userId === user.id) ?? null
        : null;
    const vendorProfile =
      user.role === "vendor"
        ? db.vendorProfiles.find((v) => v.userId === user.id) ?? null
        : null;

    const res = NextResponse.json({
      user: toPublicUser(user),
      customerProfile,
      vendorProfile,
      syncMode: getSyncMode(),
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch {
    return NextResponse.json({ error: "Malformed login request" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
