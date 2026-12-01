import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "fixo_session";

function base64UrlToUint8Array(str: string): Uint8Array {
  const base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = base64.length % 4 === 0 ? "" : "=".repeat(4 - (base64.length % 4));
  const binary = atob(base64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifySessionEdge(
  token: string | undefined
): Promise<{ userId: string; role: "customer" | "vendor" | "admin"; exp?: number } | null> {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  const secret =
    process.env.FIXO_SESSION_SECRET?.trim() ||
    "fixo-local-dev-signing-secret-configure-in-env";

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    base64UrlToUint8Array(sig) as BufferSource,
    new TextEncoder().encode(encoded)
  );
  if (!valid) return null;

  try {
    const jsonBytes = base64UrlToUint8Array(encoded);
    const payload = JSON.parse(new TextDecoder().decode(jsonBytes));
    if (!payload?.userId || !payload?.role) return null;
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const protectedRole: "customer" | "vendor" | "admin" | null =
    pathname.startsWith("/customer")
      ? "customer"
      : pathname.startsWith("/vendor")
        ? "vendor"
        : pathname.startsWith("/admin")
          ? "admin"
          : null;

  if (!protectedRole) {
    return NextResponse.next();
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;
  const session = await verifySessionEdge(token);

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (session.role !== protectedRole) {
    const target =
      session.role === "vendor"
        ? "/vendor"
        : session.role === "admin"
          ? "/admin"
          : "/customer";
    return NextResponse.redirect(new URL(target, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/customer/:path*", "/vendor/:path*", "/admin/:path*"],
};
