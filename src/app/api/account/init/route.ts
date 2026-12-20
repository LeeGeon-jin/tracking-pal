import { eq } from "drizzle-orm";
import { getDb, hasDatabaseUrl } from "@/lib/db";
import { accounts } from "@/lib/db/schema";
import { getBearerToken, dbUnavailable, jsonError } from "@/lib/api/auth";
import { cleanupUntouchedRemovedStartersForAccount } from "@/lib/api/items";
import { sha256HexNode } from "@/lib/utils/crypto";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!hasDatabaseUrl()) return dbUnavailable();

  const token = getBearerToken(req);
  if (!token) return jsonError("Missing token", 401);

  const body = (await req.json().catch(() => ({}))) as {
    restore?: boolean;
    accountId?: string;
    timezone?: string;
    theme?: string;
    locale?: string;
    defaultCity?: string | null;
    defaultLat?: number | null;
    defaultLon?: number | null;
    reminderDailyTime?: string | null;
    reminderWeeklyRule?: { weekday: number; time: string } | null;
    reminderMonthlyRule?: { day: number; time: string } | null;
  };

  const tokenHash = await sha256HexNode(token);
  const db = getDb();
  const existing = await db
    .select()
    .from(accounts)
    .where(eq(accounts.tokenHash, tokenHash))
    .limit(1);

  if (existing[0]) {
    const a = existing[0];
    await cleanupUntouchedRemovedStartersForAccount(a.id);
    return Response.json({
      accountId: a.id,
      timezone: a.timezone,
      theme: a.theme,
      locale: a.locale || "en",
      defaultCity: a.defaultCity,
      defaultLat: a.defaultLat,
      defaultLon: a.defaultLon,
      reminderDailyTime: a.reminderDailyTime,
      reminderWeeklyRule: a.reminderWeeklyRule,
      reminderMonthlyRule: a.reminderMonthlyRule,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    });
  }

  if (body.restore) {
    return jsonError("Account not found for recovery token", 404);
  }

  const now = new Date();
  const inserted = await db
    .insert(accounts)
    .values({
      id: body.accountId,
      tokenHash,
      timezone: body.timezone || "UTC",
      theme: body.theme || "system",
      locale: body.locale || "en",
      defaultCity: body.defaultCity ?? null,
      defaultLat: body.defaultLat ?? null,
      defaultLon: body.defaultLon ?? null,
      reminderDailyTime: body.reminderDailyTime ?? "21:30",
      reminderWeeklyRule: body.reminderWeeklyRule ?? { weekday: 7, time: "20:00" },
      reminderMonthlyRule: body.reminderMonthlyRule ?? { day: 1, time: "20:00" },
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  const a = inserted[0];
  return Response.json({
    accountId: a.id,
    timezone: a.timezone,
    theme: a.theme,
    locale: a.locale || "en",
    defaultCity: a.defaultCity,
    defaultLat: a.defaultLat,
    defaultLon: a.defaultLon,
    reminderDailyTime: a.reminderDailyTime,
    reminderWeeklyRule: a.reminderWeeklyRule,
    reminderMonthlyRule: a.reminderMonthlyRule,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  });
}
