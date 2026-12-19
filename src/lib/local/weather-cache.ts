"use client";

import { v4 as uuidv4 } from "uuid";
import { getLocalDb } from "./dexie";
import { ensureLocalAccount, updateLocalAccount } from "./account";
import { lastNDays, todayStr } from "@/lib/utils/date";
import type { LocalDailyWeather } from "@/lib/types";

export async function listWeatherForDates(dates: string[]): Promise<LocalDailyWeather[]> {
  const account = await ensureLocalAccount();
  const all = await getLocalDb().weather.where("accountId").equals(account.id).toArray();
  const set = new Set(dates);
  return all.filter((w) => set.has(w.weatherDate));
}

export async function getWeatherForDate(date: string): Promise<LocalDailyWeather | undefined> {
  const account = await ensureLocalAccount();
  return getLocalDb()
    .weather.where("[accountId+weatherDate]")
    .equals([account.id, date])
    .first();
}

export async function upsertWeatherRows(rows: LocalDailyWeather[]) {
  if (!rows.length) return;
  await getLocalDb().weather.bulkPut(rows);
}

export async function ensureWeekWeather(): Promise<LocalDailyWeather[]> {
  const account = await ensureLocalAccount();
  const dates = lastNDays(7, todayStr(account.timezone));
  const existing = await listWeatherForDates(dates);
  const have = new Set(existing.map((w) => w.weatherDate));
  const missing = dates.filter((d) => !have.has(d));

  if (!account.defaultLat || !account.defaultLon) {
    return existing;
  }

  if (missing.length === 0) return existing;

  try {
    const token = account.token;
    const res = await fetch("/api/weather", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        lat: account.defaultLat,
        lon: account.defaultLon,
        city: account.defaultCity,
        startDate: dates[0],
        endDate: dates[dates.length - 1],
        accountId: account.id,
      }),
    });
    if (!res.ok) return existing;
    const data = (await res.json()) as { weather: LocalDailyWeather[] };
    const rows = (data.weather || []).map((w) => ({
      ...w,
      id: w.id || uuidv4(),
      accountId: account.id,
    }));
    await upsertWeatherRows(rows);
    return listWeatherForDates(dates);
  } catch {
    return existing;
  }
}

export async function applyCitySelection(city: {
  name: string;
  latitude: number;
  longitude: number;
}) {
  // Persist exact GPS (no city-center snapping). Weather API rounds to 4 decimals on fetch.
  await updateLocalAccount({
    defaultCity: city.name,
    defaultLat: city.latitude,
    defaultLon: city.longitude,
  });
  // Invalidate cached daily weather so the new suburb's temps load immediately
  const account = await ensureLocalAccount();
  const all = await getLocalDb().weather.where("accountId").equals(account.id).toArray();
  await getLocalDb().weather.bulkDelete(all.map((w) => w.id));
  return ensureWeekWeather();
}
