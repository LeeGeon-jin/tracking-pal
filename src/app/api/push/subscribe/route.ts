import { eq } from "drizzle-orm";
import { getDb, hasDatabaseUrl } from "@/lib/db";
import { pushSubscriptions } from "@/lib/db/schema";
import { resolveAccountFromRequest, dbUnavailable, jsonError } from "@/lib/api/auth";

export const runtime = "nodejs";

export async function GET() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
  return Response.json({ publicKey: publicKey || null });
}

export async function POST(req: Request) {
  if (!hasDatabaseUrl()) return dbUnavailable();
  const account = await resolveAccountFromRequest(req);
  if (!account) return jsonError("Unauthorized", 401);

  const body = (await req.json()) as {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    userAgent?: string;
  };

  if (!body.endpoint || !body.keys?.p256dh || !body.keys?.auth) {
    return jsonError("Invalid subscription", 400);
  }

  const db = getDb();
  const existing = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, body.endpoint))
    .limit(1);

  if (existing[0]) {
    await db
      .update(pushSubscriptions)
      .set({
        accountId: account.id,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
        userAgent: body.userAgent || null,
      })
      .where(eq(pushSubscriptions.id, existing[0].id));
  } else {
    await db.insert(pushSubscriptions).values({
      accountId: account.id,
      endpoint: body.endpoint,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
      userAgent: body.userAgent || null,
    });
  }

  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!hasDatabaseUrl()) return dbUnavailable();
  const account = await resolveAccountFromRequest(req);
  if (!account) return jsonError("Unauthorized", 401);

  const body = (await req.json()) as { endpoint?: string };
  if (!body.endpoint) return jsonError("endpoint required", 400);

  const db = getDb();
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, body.endpoint));
  return Response.json({ ok: true });
}
