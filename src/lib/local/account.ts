"use client";

import { v4 as uuidv4 } from "uuid";
import { generateAccountToken } from "@/lib/utils/crypto";
import { getLocalDb, getMeta, setMeta } from "./dexie";
import type { LocalAccount, ThemeMode } from "@/lib/types";

const TOKEN_KEY = "tracking_pal_token";

export function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export async function getLocalAccount(): Promise<LocalAccount | null> {
  const db = getLocalDb();
  const all = await db.account.toArray();
  return all[0] ?? null;
}

export async function ensureLocalAccount(): Promise<LocalAccount> {
  const existing = await getLocalAccount();
  if (existing) {
    if (!getStoredToken()) setStoredToken(existing.token);
    return existing;
  }

  const now = new Date().toISOString();
  const token = generateAccountToken();
  const account: LocalAccount = {
    id: uuidv4(),
    token,
    timezone: detectTimezone(),
    theme: "system",
    defaultCity: null,
    defaultLat: null,
    defaultLon: null,
    reminderDailyTime: "21:30",
    reminderWeeklyRule: { weekday: 7, time: "20:00" },
    reminderMonthlyRule: { day: 1, time: "20:00" },
    createdAt: now,
    updatedAt: now,
    lastSyncedAt: null,
  };

  await getLocalDb().account.put(account);
  setStoredToken(token);
  await setMeta("bootstrapped", "1");
  return account;
}

export async function updateLocalAccount(
  patch: Partial<LocalAccount>,
): Promise<LocalAccount> {
  const account = await ensureLocalAccount();
  const next: LocalAccount = {
    ...account,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await getLocalDb().account.put(next);
  if (patch.token) setStoredToken(patch.token);
  return next;
}

export async function restoreAccountFromToken(token: string): Promise<LocalAccount> {
  const clean = token.trim().replace(/^#/, "");
  if (!clean) throw new Error("恢复码无效");

  setStoredToken(clean);

  // Try server restore if online
  try {
    const res = await fetch("/api/account/init", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${clean}`,
      },
      body: JSON.stringify({
        restore: true,
        timezone: detectTimezone(),
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        accountId: string;
        timezone: string;
        theme: ThemeMode;
        defaultCity: string | null;
        defaultLat: number | null;
        defaultLon: number | null;
        reminderDailyTime: string | null;
        reminderWeeklyRule: LocalAccount["reminderWeeklyRule"];
        reminderMonthlyRule: LocalAccount["reminderMonthlyRule"];
        createdAt: string;
        updatedAt: string;
      };
      const now = new Date().toISOString();
      const account: LocalAccount = {
        id: data.accountId,
        token: clean,
        timezone: data.timezone || detectTimezone(),
        theme: data.theme || "system",
        defaultCity: data.defaultCity,
        defaultLat: data.defaultLat,
        defaultLon: data.defaultLon,
        reminderDailyTime: data.reminderDailyTime,
        reminderWeeklyRule: data.reminderWeeklyRule,
        reminderMonthlyRule: data.reminderMonthlyRule,
        createdAt: data.createdAt || now,
        updatedAt: data.updatedAt || now,
        lastSyncedAt: null,
      };
      const db = getLocalDb();
      await db.transaction("rw", db.account, db.items, db.entries, db.weather, async () => {
        await db.account.clear();
        await db.items.clear();
        await db.entries.clear();
        await db.weather.clear();
        await db.account.put(account);
      });
      return account;
    }
  } catch {
    /* offline restore keeps token for later sync */
  }

  const now = new Date().toISOString();
  const account: LocalAccount = {
    id: uuidv4(),
    token: clean,
    timezone: detectTimezone(),
    theme: "system",
    defaultCity: null,
    defaultLat: null,
    defaultLon: null,
    reminderDailyTime: "21:30",
    reminderWeeklyRule: { weekday: 7, time: "20:00" },
    reminderMonthlyRule: { day: 1, time: "20:00" },
    createdAt: now,
    updatedAt: now,
    lastSyncedAt: null,
  };
  const db = getLocalDb();
  await db.transaction("rw", db.account, async () => {
    await db.account.clear();
    await db.account.put(account);
  });
  return account;
}

export function buildRecoveryUrl(token: string): string {
  if (typeof window === "undefined") return `/recover#${token}`;
  return `${window.location.origin}/recover#${token}`;
}

export async function wasBootstrapped(): Promise<boolean> {
  return (await getMeta("bootstrapped")) === "1";
}
