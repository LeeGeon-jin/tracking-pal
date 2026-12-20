"use client";

import { ensureLocalAccount, updateLocalAccount } from "./account";
import { getLocalDb } from "./dexie";
import {
  cleanupUntouchedRemovedStarters,
  ensureDefaultStartersEnabled,
} from "./items";
import type { SyncResponse } from "@/lib/types";

let syncing = false;

export async function initAccountWithServer(): Promise<boolean> {
  const account = await ensureLocalAccount();
  try {
    const res = await fetch("/api/account/init", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${account.token}`,
      },
      body: JSON.stringify({
        accountId: account.id,
        timezone: account.timezone,
        theme: account.theme,
        locale: account.locale,
        defaultCity: account.defaultCity,
        defaultLat: account.defaultLat,
        defaultLon: account.defaultLon,
        reminderDailyTime: account.reminderDailyTime,
        reminderWeeklyRule: account.reminderWeeklyRule,
        reminderMonthlyRule: account.reminderMonthlyRule,
      }),
    });
    if (res.status === 503) return false; // DB not configured
    if (!res.ok) return false;
    const data = (await res.json()) as { accountId: string };
    if (data.accountId && data.accountId !== account.id) {
      await updateLocalAccount({ id: data.accountId });
    }
    return true;
  } catch {
    return false;
  }
}

export async function syncNow(): Promise<boolean> {
  if (syncing) return false;
  syncing = true;
  try {
    const account = await ensureLocalAccount();
    const db = getLocalDb();
    const [items, entries, weather] = await Promise.all([
      db.items.where("accountId").equals(account.id).toArray(),
      db.entries.where("accountId").equals(account.id).toArray(),
      db.weather.where("accountId").equals(account.id).toArray(),
    ]);

    const res = await fetch("/api/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${account.token}`,
      },
      body: JSON.stringify({
        lastSyncedAt: account.lastSyncedAt,
        account: {
          id: account.id,
          timezone: account.timezone,
          theme: account.theme,
          locale: account.locale,
          defaultCity: account.defaultCity,
          defaultLat: account.defaultLat,
          defaultLon: account.defaultLon,
          reminderDailyTime: account.reminderDailyTime,
          reminderWeeklyRule: account.reminderWeeklyRule,
          reminderMonthlyRule: account.reminderMonthlyRule,
          updatedAt: account.updatedAt,
        },
        items,
        entries,
        weather,
      }),
    });

    if (res.status === 503) return false;
    if (!res.ok) return false;

    const data = (await res.json()) as SyncResponse;
    await db.transaction("rw", db.account, db.items, db.entries, db.weather, async () => {
      if (data.account) {
        await updateLocalAccount({
          id: data.account.id,
          timezone: data.account.timezone,
          theme: data.account.theme,
          locale: data.account.locale,
          defaultCity: data.account.defaultCity,
          defaultLat: data.account.defaultLat,
          defaultLon: data.account.defaultLon,
          reminderDailyTime: data.account.reminderDailyTime,
          reminderWeeklyRule: data.account.reminderWeeklyRule,
          reminderMonthlyRule: data.account.reminderMonthlyRule,
          createdAt: data.account.createdAt,
          updatedAt: data.account.updatedAt,
          lastSyncedAt: data.serverTime,
        });
      } else {
        await updateLocalAccount({ lastSyncedAt: data.serverTime });
      }

      if (data.items?.length) {
        for (const item of data.items) {
          const local = await db.items.get(item.id);
          if (!local || local.updatedAt <= item.updatedAt) {
            await db.items.put({ ...item, accountId: account.id });
          }
        }
      }
      if (data.entries?.length) {
        for (const entry of data.entries) {
          const local = await db.entries.get(entry.id);
          if (!local || local.updatedAt <= entry.updatedAt) {
            await db.entries.put({ ...entry, accountId: account.id });
          }
        }
      }
      if (data.weather?.length) {
        for (const w of data.weather) {
          await db.weather.put({ ...w, accountId: account.id });
        }
      }
    });
    return true;
  } catch {
    return false;
  } finally {
    syncing = false;
  }
}

export async function bootstrapSync() {
  await ensureLocalAccount();
  await cleanupUntouchedRemovedStarters();
  await ensureDefaultStartersEnabled();
  await initAccountWithServer();
  await syncNow();
  // Server may still hold an untouched medication starter; drop it locally after pull.
  await cleanupUntouchedRemovedStarters();
}
