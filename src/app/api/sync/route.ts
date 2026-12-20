import { and, eq, gt } from "drizzle-orm";
import { getDb, hasDatabaseUrl } from "@/lib/db";
import {
  accounts,
  dailyWeather,
  trackerEntries,
  trackerItems,
} from "@/lib/db/schema";
import { resolveAccountFromRequest, dbUnavailable, jsonError } from "@/lib/api/auth";
import {
  cleanupUntouchedRemovedStartersForAccount,
  validateStartDateInSchema,
} from "@/lib/api/items";
import type {
  LocalDailyWeather,
  LocalTrackerEntry,
  LocalTrackerItem,
} from "@/lib/types";

export const runtime = "nodejs";

function toIso(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  if (typeof d === "string") return d;
  return d.toISOString();
}

export async function POST(req: Request) {
  if (!hasDatabaseUrl()) return dbUnavailable();

  const account = await resolveAccountFromRequest(req);
  if (!account) return jsonError("Unauthorized", 401);

  const body = (await req.json()) as {
    lastSyncedAt?: string | null;
    account?: {
      timezone?: string;
      theme?: string;
      locale?: string;
      defaultCity?: string | null;
      defaultLat?: number | null;
      defaultLon?: number | null;
      reminderDailyTime?: string | null;
      reminderWeeklyRule?: { weekday: number; time: string } | null;
      reminderMonthlyRule?: { day: number; time: string } | null;
      updatedAt?: string;
    };
    items?: LocalTrackerItem[];
    entries?: LocalTrackerEntry[];
    weather?: LocalDailyWeather[];
  };

  const db = getDb();
  const serverTime = new Date();

  // Merge account settings (last-write-wins by updatedAt)
  if (body.account?.updatedAt) {
    const clientUpdated = new Date(body.account.updatedAt);
    if (clientUpdated >= account.updatedAt) {
      await db
        .update(accounts)
        .set({
          timezone: body.account.timezone ?? account.timezone,
          theme: body.account.theme ?? account.theme,
          locale: body.account.locale ?? account.locale ?? "en",
          defaultCity: body.account.defaultCity ?? account.defaultCity,
          defaultLat: body.account.defaultLat ?? account.defaultLat,
          defaultLon: body.account.defaultLon ?? account.defaultLon,
          reminderDailyTime: body.account.reminderDailyTime ?? account.reminderDailyTime,
          reminderWeeklyRule:
            body.account.reminderWeeklyRule ?? account.reminderWeeklyRule,
          reminderMonthlyRule:
            body.account.reminderMonthlyRule ?? account.reminderMonthlyRule,
          updatedAt: serverTime,
        })
        .where(eq(accounts.id, account.id));
    }
  }

  // Upsert items (sanitize/validate fieldSchema.startDate like POST/PATCH /api/items)
  for (const item of body.items || []) {
    const validated = validateStartDateInSchema(item.fieldSchema);
    if (!validated.ok) return jsonError(validated.error, 400);
    const fieldSchema = validated.fieldSchema;
    const existing = await db
      .select()
      .from(trackerItems)
      .where(eq(trackerItems.id, item.id))
      .limit(1);
    const clientUpdated = new Date(item.updatedAt);
    if (!existing[0]) {
      await db.insert(trackerItems).values({
        id: item.id,
        accountId: account.id,
        name: item.name,
        icon: item.icon,
        color: item.color,
        cadence: item.cadence,
        displayZone: item.displayZone,
        fieldType: item.fieldType,
        fieldSchema,
        defaultTime: item.defaultTime,
        isRecurring: item.isRecurring,
        sortOrder: item.sortOrder,
        isArchived: item.isArchived,
        createdAt: new Date(item.createdAt),
        updatedAt: clientUpdated,
      });
    } else if (clientUpdated >= existing[0].updatedAt) {
      await db
        .update(trackerItems)
        .set({
          name: item.name,
          icon: item.icon,
          color: item.color,
          cadence: item.cadence,
          displayZone: item.displayZone,
          fieldType: item.fieldType,
          fieldSchema,
          defaultTime: item.defaultTime,
          isRecurring: item.isRecurring,
          sortOrder: item.sortOrder,
          isArchived: item.isArchived,
          updatedAt: clientUpdated,
        })
        .where(eq(trackerItems.id, item.id));
    }
  }

  await cleanupUntouchedRemovedStartersForAccount(account.id);

  // Upsert entries
  for (const entry of body.entries || []) {
    const existing = await db
      .select()
      .from(trackerEntries)
      .where(eq(trackerEntries.id, entry.id))
      .limit(1);
    const clientUpdated = new Date(entry.updatedAt);
    if (!existing[0]) {
      await db.insert(trackerEntries).values({
        id: entry.id,
        accountId: account.id,
        itemId: entry.itemId,
        entryDate: entry.entryDate,
        valueJson: entry.valueJson,
        note: entry.note,
        inputMethod: entry.inputMethod,
        deletedAt: entry.deletedAt ? new Date(entry.deletedAt) : null,
        createdAt: new Date(entry.createdAt),
        updatedAt: clientUpdated,
      });
    } else if (clientUpdated >= existing[0].updatedAt) {
      await db
        .update(trackerEntries)
        .set({
          valueJson: entry.valueJson,
          note: entry.note,
          inputMethod: entry.inputMethod,
          deletedAt: entry.deletedAt ? new Date(entry.deletedAt) : null,
          updatedAt: clientUpdated,
        })
        .where(eq(trackerEntries.id, entry.id));
    }
  }

  // Upsert weather
  for (const w of body.weather || []) {
    const existing = await db
      .select()
      .from(dailyWeather)
      .where(
        and(
          eq(dailyWeather.accountId, account.id),
          eq(dailyWeather.weatherDate, w.weatherDate),
        ),
      )
      .limit(1);
    if (!existing[0]) {
      await db.insert(dailyWeather).values({
        id: w.id,
        accountId: account.id,
        weatherDate: w.weatherDate,
        city: w.city,
        weatherCode: w.weatherCode,
        weatherLabel: w.weatherLabel,
        tempMin: w.tempMin,
        tempMax: w.tempMax,
        tempAvg: w.tempAvg,
        humidityAvg: w.humidityAvg,
        fetchedAt: new Date(w.fetchedAt),
      });
    } else {
      await db
        .update(dailyWeather)
        .set({
          city: w.city,
          weatherCode: w.weatherCode,
          weatherLabel: w.weatherLabel,
          tempMin: w.tempMin,
          tempMax: w.tempMax,
          tempAvg: w.tempAvg,
          humidityAvg: w.humidityAvg,
          fetchedAt: new Date(w.fetchedAt),
        })
        .where(eq(dailyWeather.id, existing[0].id));
    }
  }

  const since = body.lastSyncedAt ? new Date(body.lastSyncedAt) : new Date(0);

  const [freshAccount] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.id, account.id))
    .limit(1);

  const items = await db
    .select()
    .from(trackerItems)
    .where(and(eq(trackerItems.accountId, account.id), gt(trackerItems.updatedAt, since)));

  const entries = await db
    .select()
    .from(trackerEntries)
    .where(and(eq(trackerEntries.accountId, account.id), gt(trackerEntries.updatedAt, since)));

  const weatherRows = await db
    .select()
    .from(dailyWeather)
    .where(eq(dailyWeather.accountId, account.id));

  return Response.json({
    account: {
      id: freshAccount.id,
      timezone: freshAccount.timezone,
      theme: freshAccount.theme,
      locale: freshAccount.locale || "en",
      defaultCity: freshAccount.defaultCity,
      defaultLat: freshAccount.defaultLat,
      defaultLon: freshAccount.defaultLon,
      reminderDailyTime: freshAccount.reminderDailyTime,
      reminderWeeklyRule: freshAccount.reminderWeeklyRule,
      reminderMonthlyRule: freshAccount.reminderMonthlyRule,
      createdAt: freshAccount.createdAt.toISOString(),
      updatedAt: freshAccount.updatedAt.toISOString(),
    },
    items: items.map((i) => ({
      id: i.id,
      accountId: i.accountId,
      name: i.name,
      icon: i.icon,
      color: i.color,
      cadence: i.cadence as LocalTrackerItem["cadence"],
      displayZone: i.displayZone as LocalTrackerItem["displayZone"],
      fieldType: i.fieldType as LocalTrackerItem["fieldType"],
      fieldSchema: i.fieldSchema,
      defaultTime: i.defaultTime,
      isRecurring: i.isRecurring,
      sortOrder: i.sortOrder,
      isArchived: i.isArchived,
      createdAt: i.createdAt.toISOString(),
      updatedAt: i.updatedAt.toISOString(),
    })),
    entries: entries.map((e) => ({
      id: e.id,
      accountId: e.accountId,
      itemId: e.itemId,
      entryDate: e.entryDate,
      valueJson: e.valueJson,
      note: e.note,
      inputMethod: e.inputMethod as LocalTrackerEntry["inputMethod"],
      deletedAt: toIso(e.deletedAt),
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    })),
    weather: weatherRows.map((w) => ({
      id: w.id,
      accountId: w.accountId,
      weatherDate: w.weatherDate,
      city: w.city,
      weatherCode: w.weatherCode,
      weatherLabel: w.weatherLabel,
      tempMin: w.tempMin,
      tempMax: w.tempMax,
      tempAvg: w.tempAvg,
      humidityAvg: w.humidityAvg,
      fetchedAt: w.fetchedAt.toISOString(),
    })),
    serverTime: serverTime.toISOString(),
  });
}
