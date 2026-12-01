import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, hashResetToken } from "@/lib/auth";
import { mutateDb } from "@/lib/store";

const ResetSchema = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(6, "Password must be at least 6 characters").max(72),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reset payload" },
        { status: 400 }
      );
    }

    const tokenHash = hashResetToken(parsed.data.token.trim());
    const nowMs = Date.now();

    const outcome = await mutateDb("PASSWORD_RESET_COMPLETED", (db) => {
      const user = db.users.find(
        (u) =>
          u.resetTokenHash === tokenHash &&
          u.resetTokenExpiresAt &&
          Date.parse(u.resetTokenExpiresAt) > nowMs
      );
      if (!user) {
        return { error: "Reset token is invalid or has expired", status: 400 as const };
      }

      user.passwordHash = hashPassword(parsed.data.newPassword);
      delete user.resetTokenHash;
      delete user.resetTokenExpiresAt;
      return { ok: true };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json({ ok: true, message: "Password updated successfully. You can now sign in." });
  } catch {
    return NextResponse.json({ error: "Failed to reset password" }, { status: 400 });
  }
}
