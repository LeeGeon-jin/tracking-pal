import { and, eq, isNull } from "drizzle-orm";
import {
  dbUnavailable,
  jsonError,
  resolveAccountFromRawToken,
} from "@/lib/api/auth";
import { buildCalendarFeed } from "@/lib/calendar/ics";
import { getDb, hasDatabaseUrl } from "@/lib/db";
import { dailyWeather, trackerEntries, trackerItems } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET(req: Request) {
  if (!hasDatabaseUrl()) return dbUnavailable();

  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  const account = await resolveAccountFromRawToken(token);
  if (!account) return jsonError("Unauthorized", 401);

  const weatherParam = url.searchParams.get("weather");
  const includeWeather = weatherParam !== "0" && weatherParam !== "false";

  const db = getDb();

  const [items, entries, weather] = await Promise.all([
    db.select().from(trackerItems).where(eq(trackerItems.accountId, account.id)),
    db
      .select()
      .from(trackerEntries)
      .where(
        and(eq(trackerEntries.accountId, account.id), isNull(trackerEntries.deletedAt)),
      ),
    includeWeather
      ? db.select().from(dailyWeather).where(eq(dailyWeather.accountId, account.id))
      : Promise.resolve([]),
  ]);

  const body = buildCalendarFeed({
    accountId: account.id,
    timezone: account.timezone || "UTC",
    locale: account.locale || "en",
    items: items.map((i) => ({
      id: i.id,
      name: i.name,
      icon: i.icon,
      fieldType: i.fieldType,
      fieldSchema: i.fieldSchema || {},
    })),
    entries: entries.map((e) => ({
      id: e.id,
      itemId: e.itemId,
      entryDate: String(e.entryDate),
      valueJson: e.valueJson || {},
      note: e.note,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
      deletedAt: e.deletedAt,
    })),
    weather: weather.map((w) => ({
      weatherDate: String(w.weatherDate),
      city: w.city,
      weatherCode: w.weatherCode,
      tempMin: w.tempMin,
      tempMax: w.tempMax,
      humidityAvg: w.humidityAvg,
      fetchedAt: w.fetchedAt,
    })),
    includeWeather,
  });

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="tracking-pal.ics"',
      "Cache-Control": "private, no-cache",
    },
  });
}
