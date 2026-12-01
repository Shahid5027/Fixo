import { NextResponse } from "next/server";
import { z } from "zod";
import { generateResetToken } from "@/lib/auth";
import { mutateDb } from "@/lib/store";

const ForgotSchema = z.object({
  email: z.string().email(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ForgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const { rawToken, tokenHash } = generateResetToken();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const matched = await mutateDb("PASSWORD_RESET_REQUESTED", (db) => {
      const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (!user) return false;
      user.resetTokenHash = tokenHash;
      user.resetTokenExpiresAt = expiresAt;
      return true;
    });

    const origin = request.headers.get("origin") || "http://localhost:3000";
    const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(rawToken)}`;

    // If Resend is configured, dispatch actual reset email
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const mailFrom = process.env.FIXO_MAIL_FROM?.trim() || "Fixo <no-reply@fixo.local>";
    let emailDispatched = false;

    if (matched && resendKey) {
      try {
        const emailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: mailFrom,
            to: [normalizedEmail],
            subject: "Reset your Fixo password",
            html: `<p>Click the link below to reset your Fixo password (valid for 15 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
          }),
        });
        emailDispatched = emailRes.ok;
      } catch {
        emailDispatched = false;
      }
    }

    const isDev = process.env.NODE_ENV !== "production";

    return NextResponse.json({
      ok: true,
      emailDispatched,
      message: emailDispatched
        ? "If an account exists for that email, a password reset link has been sent."
        : "Reset token generated. No outbound email provider (RESEND_API_KEY) is configured on this server.",
      // Only expose reset URL locally in non-production when no email provider exists
      ...(matched && !emailDispatched && isDev ? { devResetUrl: resetUrl } : {}),
    });
  } catch {
    return NextResponse.json({ error: "Failed to process forgot-password request" }, { status: 400 });
  }
}
