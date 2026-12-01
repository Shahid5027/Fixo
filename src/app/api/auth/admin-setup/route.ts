import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, SESSION_COOKIE_NAME, signSessionToken, toPublicUser } from "@/lib/auth";
import { mutateDb } from "@/lib/store";

const AdminSetupSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8, "Admin password must be at least 8 characters").max(72),
});

/**
 * Allows creating the very first Admin account ONLY when zero admin accounts exist.
 * Permanently locked once an admin exists.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = AdminSetupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid admin setup data" },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const outcome = await mutateDb("ADMIN_INITIALIZED", (db) => {
      if (db.users.some((u) => u.role === "admin")) {
        return { error: "An administrator account already exists", status: 403 as const };
      }
      const normalizedEmail = parsed.data.email.trim().toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        return { error: "Email already in use", status: 409 as const };
      }

      const adminUser = {
        id: `user-admin-${Date.now()}`,
        email: normalizedEmail,
        passwordHash: hashPassword(parsed.data.password),
        name: parsed.data.name.trim(),
        phone: "",
        role: "admin" as const,
        createdAt: now,
      };
      db.users.push(adminUser);
      return { user: adminUser };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    const token = signSessionToken({
      userId: outcome.user.id,
      role: "admin",
      iat: Date.now(),
    });

    const res = NextResponse.json({ user: toPublicUser(outcome.user) }, { status: 201 });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Failed to create admin" }, { status: 400 });
  }
}
