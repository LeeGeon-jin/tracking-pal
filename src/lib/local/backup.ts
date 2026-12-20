"use client";

import {
  buildBackupDocument,
  parseBackupJson,
  remapBackupToAccount,
  type BackupDocument,
  type ImportMode,
  type ImportSummary,
} from "@/lib/backup/schema";
import { isAppLocale } from "@/lib/i18n/locales";
import type {
  AllDayStripLayout,
  LocalAccount,
  LocalDailyWeather,
  LocalTrackerEntry,
  LocalTrackerItem,
} from "@/lib/types";
import { ensureLocalAccount, setStoredLocale, updateLocalAccount } from "./account";
import { getLocalDb } from "./dexie";

const ALLDAY_LAYOUT_KEY = "tracking_pal_allday_layout";
const ALLDAY_LAYOUTS: AllDayStripLayout[] = ["wrap", "scroll_bar", "scroll_clean"];

export function readAllDayLayout(): AllDayStripLayout | null {
  if (typeof window === "undefined") return null;
  const value = localStorage.getItem(ALLDAY_LAYOUT_KEY);
  if (value && (ALLDAY_LAYOUTS as string[]).includes(value)) {
    return value as AllDayStripLayout;
  }
  return null;
}

export function writeAllDayLayout(layout: AllDayStripLayout) {
  localStorage.setItem(ALLDAY_LAYOUT_KEY, layout);
}

export async function buildLocalBackup(): Promise<BackupDocument> {
  const account = await ensureLocalAccount();
  const db = getLocalDb();
  const [items, entries, weather] = await Promise.all([
    db.items.where("accountId").equals(account.id).toArray(),
    db.entries.where("accountId").equals(account.id).toArray(),
    db.weather.where("accountId").equals(account.id).toArray(),
  ]);
  return buildBackupDocument({
    account,
    items,
    entries,
    weather,
    allDayLayout: readAllDayLayout() || undefined,
  });
}

export function downloadBackupJson(doc: BackupDocument, filename: string) {
  const blob = new Blob([JSON.stringify(doc, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function validateBackupFileText(text: string):
  | { ok: true; data: BackupDocument }
  | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    return { ok: false, error: "Invalid or corrupted backup file" };
  }
  return parseBackupJson(raw);
}

function preferNewer<T extends { updatedAt: string }>(a: T, b: T): T {
  return a.updatedAt >= b.updatedAt ? a : b;
}

async function applyPreferences(
  prefs: BackupDocument["preferences"],
): Promise<LocalAccount> {
  const patch: Partial<LocalAccount> = {
    timezone: prefs.timezone,
    theme: prefs.theme,
    locale: isAppLocale(prefs.locale) ? prefs.locale : undefined,
    defaultCity: prefs.defaultCity,
    defaultLat: prefs.defaultLat,
    defaultLon: prefs.defaultLon,
    reminderDailyTime: prefs.reminderDailyTime,
    reminderWeeklyRule: prefs.reminderWeeklyRule,
    reminderMonthlyRule: prefs.reminderMonthlyRule,
  };
  const next = await updateLocalAccount(patch);
  if (prefs.locale && isAppLocale(prefs.locale)) {
    setStoredLocale(prefs.locale);
  }
  if (prefs.allDayLayout) {
    writeAllDayLayout(prefs.allDayLayout);
  }
  return next;
}

/**
 * Apply a validated backup to IndexedDB.
 * Keeps the current account id/token; remaps imported rows onto it.
 */
export async function applyLocalImport(
  data: BackupDocument,
  mode: ImportMode,
): Promise<ImportSummary> {
  const account = await ensureLocalAccount();
  const remapped = remapBackupToAccount(data, account.id);
  const db = getLocalDb();

  if (mode === "overwrite") {
    await db.transaction("rw", db.account, db.items, db.entries, db.weather, async () => {
      await db.items.where("accountId").equals(account.id).delete();
      await db.entries.where("accountId").equals(account.id).delete();
      await db.weather.where("accountId").equals(account.id).delete();
      await db.items.bulkPut(remapped.items as LocalTrackerItem[]);
      await db.entries.bulkPut(remapped.entries as LocalTrackerEntry[]);
      await db.weather.bulkPut(remapped.weather as LocalDailyWeather[]);
    });
    await applyPreferences(remapped.preferences);
    return {
      mode,
      items: remapped.items.length,
      entries: remapped.entries.length,
      weather: remapped.weather.length,
      preferencesUpdated: true,
    };
  }

  // Merge: upsert by id; also dedupe entries by itemId+entryDate when ids differ
  let itemsTouched = 0;
  let entriesTouched = 0;
  let weatherTouched = 0;

  await db.transaction("rw", db.items, db.entries, db.weather, async () => {
    for (const item of remapped.items) {
      const existing = await db.items.get(item.id);
      if (!existing) {
        await db.items.put(item);
        itemsTouched += 1;
      } else {
        const next = preferNewer(existing, item);
        if (next !== existing) {
          await db.items.put({ ...next, accountId: account.id });
          itemsTouched += 1;
        }
      }
    }

    const localEntries = await db.entries.where("accountId").equals(account.id).toArray();
    const byItemDate = new Map<string, LocalTrackerEntry>();
    for (const e of localEntries) {
      if (e.deletedAt) continue;
      byItemDate.set(`${e.itemId}|${e.entryDate}`, e);
    }

    for (const entry of remapped.entries) {
      const existingById = await db.entries.get(entry.id);
      if (existingById) {
        const next = preferNewer(existingById, entry);
        if (next !== existingById) {
          await db.entries.put({ ...next, accountId: account.id });
          entriesTouched += 1;
        }
        continue;
      }

      const key = `${entry.itemId}|${entry.entryDate}`;
      const twin = byItemDate.get(key);
      if (twin && !entry.deletedAt) {
        const next = preferNewer(twin, { ...entry, id: twin.id });
        if (next.updatedAt !== twin.updatedAt || next.valueJson !== twin.valueJson) {
          await db.entries.put({
            ...entry,
            id: twin.id,
            accountId: account.id,
          });
          entriesTouched += 1;
        }
      } else {
        await db.entries.put(entry);
        byItemDate.set(key, entry);
        entriesTouched += 1;
      }
    }

    for (const w of remapped.weather) {
      const existing = await db.weather
        .where("[accountId+weatherDate]")
        .equals([account.id, w.weatherDate])
        .first();
      if (!existing) {
        await db.weather.put(w);
        weatherTouched += 1;
      } else if (existing.fetchedAt <= w.fetchedAt) {
        await db.weather.put({ ...w, id: existing.id, accountId: account.id });
        weatherTouched += 1;
      }
    }
  });

  await applyPreferences(remapped.preferences);

  return {
    mode,
    items: itemsTouched,
    entries: entriesTouched,
    weather: weatherTouched,
    preferencesUpdated: true,
  };
}
