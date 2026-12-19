import { minutesBetween } from "@/lib/utils/date";
import type { LocalDailyWeather, LocalTrackerEntry, LocalTrackerItem } from "@/lib/types";

export type RangeKey = "7d" | "30d" | "90d" | "all";

export function filterByRange(
  entries: LocalTrackerEntry[],
  range: RangeKey,
): LocalTrackerEntry[] {
  if (range === "all") return entries;
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (days - 1));
  const cut = cutoff.toISOString().slice(0, 10);
  return entries.filter((e) => e.entryDate >= cut);
}

export function computeStreak(dates: string[]): number {
  if (!dates.length) return 0;
  const set = new Set(dates);
  let streak = 0;
  const cur = new Date();
  for (;;) {
    const key = cur.toISOString().slice(0, 10);
    if (!set.has(key)) break;
    streak += 1;
    cur.setDate(cur.getDate() - 1);
  }
  return streak;
}

export function coverageRate(entryDates: string[], rangeDays: number): number {
  if (rangeDays <= 0) return 0;
  const unique = new Set(entryDates).size;
  return Math.min(100, Math.round((unique / rangeDays) * 100));
}

export function extractNumeric(entry: LocalTrackerEntry, item: LocalTrackerItem): number | null {
  const v = entry.valueJson;
  if (item.fieldType === "number") {
    const n = Number(v.value);
    return Number.isFinite(n) ? n : null;
  }
  if (item.fieldType === "rating") {
    const n = Number(v.score);
    return Number.isFinite(n) ? n : null;
  }
  if (item.fieldType === "boolean_check") {
    return v.checked ? 1 : 0;
  }
  if (item.fieldType === "time_blocks") {
    if (typeof v.totalMinutes === "number") return v.totalMinutes as number;
    const blocks = (v.blocks as { start: string; end: string }[]) || [];
    if (!blocks.length) return null;
    return blocks.reduce((sum, b) => sum + minutesBetween(b.start, b.end), 0);
  }
  if (item.fieldType === "composite") {
    const fields = (item.fieldSchema.fields as { key: string }[]) || [];
    const scores = fields
      .map((f) => Number((v as Record<string, unknown>)[f.key]))
      .filter((n) => Number.isFinite(n));
    if (!scores.length) return null;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  }
  return null;
}

export interface ItemAnalytics {
  count: number;
  streak: number;
  coverage: number;
  average: number | null;
  total: number | null;
  series: { date: string; value: number | null }[];
}

export function analyzeItem(
  item: LocalTrackerItem,
  entries: LocalTrackerEntry[],
  range: RangeKey,
): ItemAnalytics {
  const filtered = filterByRange(entries, range);
  const dates = filtered.map((e) => e.entryDate);
  const rangeDays = range === "all" ? Math.max(dates.length, 1) : range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const nums = filtered
    .map((e) => extractNumeric(e, item))
    .filter((n): n is number => n !== null);
  const average = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
  const total =
    item.fieldType === "number" || item.fieldType === "time_blocks"
      ? nums.reduce((a, b) => a + b, 0)
      : null;

  const byDate = new Map<string, number | null>();
  for (const e of filtered) {
    byDate.set(e.entryDate, extractNumeric(e, item));
  }
  const series = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));

  return {
    count: filtered.length,
    streak: computeStreak(dates),
    coverage: coverageRate(dates, rangeDays),
    average,
    total,
    series,
  };
}

export function correlateWithWeather(
  series: { date: string; value: number | null }[],
  weather: LocalDailyWeather[],
) {
  const wmap = new Map(weather.map((w) => [w.weatherDate, w]));
  return series.map((s) => {
    const w = wmap.get(s.date);
    return {
      date: s.date,
      value: s.value,
      tempAvg: w?.tempAvg ?? null,
      humidityAvg: w?.humidityAvg ?? null,
      weatherLabel: w?.weatherLabel ?? null,
    };
  });
}
