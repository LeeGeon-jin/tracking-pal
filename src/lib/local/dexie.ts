"use client";

import Dexie, { type EntityTable } from "dexie";
import type {
  LocalAccount,
  LocalDailyWeather,
  LocalTrackerEntry,
  LocalTrackerItem,
} from "@/lib/types";

export type MetaRow = { key: string; value: string };

class TrackingPalDB extends Dexie {
  account!: EntityTable<LocalAccount, "id">;
  items!: EntityTable<LocalTrackerItem, "id">;
  entries!: EntityTable<LocalTrackerEntry, "id">;
  weather!: EntityTable<LocalDailyWeather, "id">;
  meta!: EntityTable<MetaRow, "key">;

  constructor() {
    super("tracking-pal");
    this.version(1).stores({
      account: "id",
      items: "id, accountId, sortOrder, isArchived, updatedAt",
      entries: "id, accountId, itemId, entryDate, updatedAt, [accountId+entryDate], [accountId+itemId+entryDate]",
      weather: "id, accountId, weatherDate, [accountId+weatherDate]",
      meta: "key",
    });
  }
}

let dbInstance: TrackingPalDB | null = null;

export function getLocalDb() {
  if (typeof window === "undefined") {
    throw new Error("IndexedDB is only available in the browser");
  }
  if (!dbInstance) dbInstance = new TrackingPalDB();
  return dbInstance;
}

export async function getMeta(key: string): Promise<string | null> {
  const row = await getLocalDb().meta.get(key);
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string) {
  await getLocalDb().meta.put({ key, value });
}
