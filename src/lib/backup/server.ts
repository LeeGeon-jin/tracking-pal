import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  accounts,
  dailyWeather,
  trackerEntries,
  trackerItems,
} from "@/lib/db/schema";
import { validateStartDateInSchema } from "@/lib/api/items";
import type {
  Cadence,
  DisplayZone,
  FieldType,
  InputMethod,
  LocalAccount,
  LocalDailyWeather,
  LocalTrackerEntry,
  LocalTrackerItem,
} from "@/lib/types";
import {
  buildBackupDocument,
  remapBackupToAccount,
  type BackupDocument,
  type ImportMode,
  type ImportSummary,
} from "./schema";

type AccountRow = typeof accounts.$inferSelect;

function accountToLocal(account: AccountRow): LocalAccount {
  return {
    id: account.id,
    token: "",
    timezone: account.timezone,
    theme: (account.theme as LocalAccount["theme"]) || "system",
    locale: (account.locale as LocalAccount["locale"]) || "en",
    defaultCity: account.defaultCity,
    defaultLat: account.defaultLat,
    defaultLon: account.defaultLon,
    reminderDailyTime: account.reminderDailyTime,
    reminderWeeklyRule: account.reminderWeeklyRule,
    reminderMonthlyRule: account.reminderMonthlyRule,
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
    lastSyncedAt: null,
  };
}

export async function exportAccountBackup(account: AccountRow): Promise<BackupDocument> {
  const db = getDb();
  const [items, entries, weatherRows] = await Promise.all([
    db.select().from(trackerItems).where(eq(trackerItems.accountId, account.id)),
    db.select().from(trackerEntries).where(eq(trackerEntries.accountId, account.id)),
    db.select().from(dailyWeather).where(eq(dailyWeather.accountId, account.id)),
  ]);

  const mappedItems: LocalTrackerItem[] = items.map((i) => ({
    id: i.id,
    accountId: i.accountId,
    name: i.name,
    icon: i.icon,
    color: i.color,
    cadence: i.cadence as Cadence,
    displayZone: i.displayZone as DisplayZone,
    fieldType: i.fieldType as FieldType,
    fieldSchema: i.fieldSchema,
    defaultTime: i.defaultTime,
    isRecurring: i.isRecurring,
    sortOrder: i.sortOrder,
    isArchived: i.isArchived,
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
  }));

  const mappedEntries: LocalTrackerEntry[] = entries.map((e) => ({
    id: e.id,
    accountId: e.accountId,
    itemId: e.itemId,
    entryDate: e.entryDate,
    valueJson: e.valueJson,
    note: e.note,
    inputMethod: e.inputMethod as InputMethod,
    deletedAt: e.deletedAt ? e.deletedAt.toISOString() : null,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  }));

  const mappedWeather: LocalDailyWeather[] = weatherRows.map((w) => ({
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
  }));

  return buildBackupDocument({
    account: accountToLocal(account),
    items: mappedItems,
    entries: mappedEntries,
    weather: mappedWeather,
  });
}

export async function importAccountBackup(
  account: AccountRow,
  data: BackupDocument,
  mode: ImportMode,
): Promise<ImportSummary> {
  const db = getDb();
  const remapped = remapBackupToAccount(data, account.id);
  const now = new Date();

  for (const item of remapped.items) {
    const validated = validateStartDateInSchema(item.fieldSchema);
    if (!validated.ok) {
      throw new Error(validated.error);
    }
  }

  if (mode === "overwrite") {
    await db.delete(trackerEntries).where(eq(trackerEntries.accountId, account.id));
    await db.delete(trackerItems).where(eq(trackerItems.accountId, account.id));
    await db.delete(dailyWeather).where(eq(dailyWeather.accountId, account.id));

    for (const item of remapped.items) {
      const validated = validateStartDateInSchema(item.fieldSchema);
      if (!validated.ok) throw new Error(validated.error);
      await db.insert(trackerItems).values({
        id: item.id,
        accountId: account.id,
        name: item.name,
        icon: item.icon,
        color: item.color,
        cadence: item.cadence,
        displayZone: item.displayZone,
        fieldType: item.fieldType,
        fieldSchema: validated.fieldSchema,
        defaultTime: item.defaultTime,
        isRecurring: item.isRecurring,
        sortOrder: item.sortOrder,
        isArchived: item.isArchived,
        createdAt: new Date(item.createdAt),
        updatedAt: new Date(item.updatedAt),
      });
    }

    for (const entry of remapped.entries) {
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
        updatedAt: new Date(entry.updatedAt),
      });
    }

    for (const w of remapped.weather) {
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
    }
  } else {
    for (const item of remapped.items) {
      const validated = validateStartDateInSchema(item.fieldSchema);
      if (!validated.ok) throw new Error(validated.error);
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
          fieldSchema: validated.fieldSchema,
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
            fieldSchema: validated.fieldSchema,
            defaultTime: item.defaultTime,
            isRecurring: item.isRecurring,
            sortOrder: item.sortOrder,
            isArchived: item.isArchived,
            updatedAt: clientUpdated,
          })
          .where(eq(trackerItems.id, item.id));
      }
    }

    for (const entry of remapped.entries) {
      const existingById = await db
        .select()
        .from(trackerEntries)
        .where(eq(trackerEntries.id, entry.id))
        .limit(1);
      const clientUpdated = new Date(entry.updatedAt);

      if (existingById[0]) {
        if (clientUpdated >= existingById[0].updatedAt) {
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
        continue;
      }

      const twins = await db
        .select()
        .from(trackerEntries)
        .where(
          and(
            eq(trackerEntries.accountId, account.id),
            eq(trackerEntries.itemId, entry.itemId),
            eq(trackerEntries.entryDate, entry.entryDate),
          ),
        )
        .limit(1);

      if (twins[0] && !entry.deletedAt) {
        if (clientUpdated >= twins[0].updatedAt) {
          await db
            .update(trackerEntries)
            .set({
              valueJson: entry.valueJson,
              note: entry.note,
              inputMethod: entry.inputMethod,
              deletedAt: null,
              updatedAt: clientUpdated,
            })
            .where(eq(trackerEntries.id, twins[0].id));
        }
      } else {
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
      }
    }

    for (const w of remapped.weather) {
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
  }

  const prefs = remapped.preferences;
  await db
    .update(accounts)
    .set({
      timezone: prefs.timezone,
      theme: prefs.theme,
      locale: prefs.locale,
      defaultCity: prefs.defaultCity,
      defaultLat: prefs.defaultLat,
      defaultLon: prefs.defaultLon,
      reminderDailyTime: prefs.reminderDailyTime,
      reminderWeeklyRule: prefs.reminderWeeklyRule,
      reminderMonthlyRule: prefs.reminderMonthlyRule,
      updatedAt: now,
    })
    .where(eq(accounts.id, account.id));

  return {
    mode,
    items: remapped.items.length,
    entries: remapped.entries.length,
    weather: remapped.weather.length,
    preferencesUpdated: true,
  };
}
