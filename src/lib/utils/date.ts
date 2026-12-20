import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  getISOWeek,
  getISOWeekYear,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subDays,
} from "date-fns";
import { enUS } from "date-fns/locale";

export type DateStr = string; // YYYY-MM-DD

export function toDateStr(d: Date): DateStr {
  return format(d, "yyyy-MM-dd");
}

export function parseDateStr(s: DateStr): Date {
  return parseISO(s);
}

/** True when value is a real calendar date in `YYYY-MM-DD` form (rejects 2024-02-31). */
export function isValidDateStr(value: unknown): value is DateStr {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = parseISO(value);
  if (Number.isNaN(d.getTime())) return false;
  return format(d, "yyyy-MM-dd") === value;
}

export function todayStr(timezone?: string): DateStr {
  if (timezone) {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
    } catch {
      /* fallthrough */
    }
  }
  return toDateStr(new Date());
}

export function nowTimeStr(timezone?: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || undefined,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
  } catch {
    return format(new Date(), "HH:mm");
  }
}

export function getWeekDays(anchor: DateStr): Date[] {
  const d = parseDateStr(anchor);
  const start = startOfWeek(d, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthGrid(anchor: DateStr): Date[] {
  const d = parseDateStr(anchor);
  const start = startOfWeek(startOfMonth(d), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(d), { weekStartsOn: 1 });
  const days: Date[] = [];
  let cur = start;
  while (cur <= end) {
    days.push(cur);
    cur = addDays(cur, 1);
  }
  return days;
}

export function shiftWeek(anchor: DateStr, delta: number): DateStr {
  return toDateStr(addDays(parseDateStr(anchor), delta * 7));
}

export function shiftDay(anchor: DateStr, delta: number): DateStr {
  return toDateStr(addDays(parseDateStr(anchor), delta));
}

export function shiftMonth(anchor: DateStr, delta: number): DateStr {
  return toDateStr(addMonths(parseDateStr(anchor), delta));
}

export function formatSelectedDate(dateStr: DateStr): string {
  const d = parseDateStr(dateStr);
  return format(d, "MMMM d, yyyy - EEEE", { locale: enUS });
}

export function formatMonthLabel(dateStr: DateStr): string {
  return format(parseDateStr(dateStr), "MMMM", { locale: enUS });
}

export function weekdayChar(d: Date): string {
  const map = ["日", "一", "二", "三", "四", "五", "六"];
  return map[d.getDay()];
}

export function isToday(d: Date | DateStr): boolean {
  const date = typeof d === "string" ? parseDateStr(d) : d;
  return isSameDay(date, new Date());
}

export function sameMonth(a: Date, b: Date): boolean {
  return isSameMonth(a, b);
}

export function periodKeyForCadence(
  cadence: "daily" | "weekly" | "monthly",
  date = new Date(),
): string {
  if (cadence === "daily") return toDateStr(date);
  if (cadence === "weekly") {
    const year = getISOWeekYear(date);
    const week = String(getISOWeek(date)).padStart(2, "0");
    return `${year}-W${week}`;
  }
  return format(date, "yyyy-MM");
}

export function minutesBetween(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const startM = sh * 60 + sm;
  let endM = eh * 60 + em;
  if (endM <= startM) endM += 24 * 60;
  return endM - startM;
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function lastNDays(n: number, end = todayStr()): DateStr[] {
  const endD = parseDateStr(end);
  return Array.from({ length: n }, (_, i) => toDateStr(subDays(endD, n - 1 - i)));
}

/** Approximate lunar date label (simplified display helper). */
export function approxLunarLabel(dateStr: DateStr): string {
  // Lightweight placeholder label for Phase 1 visual parity; not an astronomical calendar.
  const d = parseDateStr(dateStr);
  const day = d.getDate();
  const lunarDays = [
    "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
  ];
  return lunarDays[(day - 1) % 30];
}
