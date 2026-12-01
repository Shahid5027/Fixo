import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { mutateDb } from "@/lib/store";

export async function PATCH() {
  const auth = await requireAuth(["customer", "vendor", "admin"]);
  if (!auth.ok) return auth.response;

  await mutateDb("NOTIFICATIONS_READ", (db) => {
    for (const n of db.notifications) {
      if (n.userId === auth.ctx.user.id) {
        n.read = true;
      }
    }
  });

  return NextResponse.json({ ok: true });
}
