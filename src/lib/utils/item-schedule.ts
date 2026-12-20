import { getISODay } from "date-fns";
import type { LocalTrackerItem } from "@/lib/types";
import { isValidDateStr, parseDateStr, type DateStr } from "@/lib/utils/date";

/** ISO weekday: 1 = Monday … 7 = Sunday (matches app Mon–Sun weeks). */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

const DEFAULT_WEEKDAY: IsoWeekday = 7;

export function isoWeekdayFromDate(date: Date): IsoWeekday {
  return getISODay(date) as IsoWeekday;
}

export function isoWeekdayFromDateStr(dateStr: DateStr): IsoWeekday {
  return isoWeekdayFromDate(parseDateStr(dateStr));
}

function isValidWeekday(value: unknown): value is IsoWeekday {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 7
  );
}

function weekdayFromCreatedAt(createdAt: string | undefined): IsoWeekday {
  if (!createdAt) return DEFAULT_WEEKDAY;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return DEFAULT_WEEKDAY;
  return isoWeekdayFromDate(d);
}

/**
 * For weekly items: configured `fieldSchema.weekday` (1–7), or a deterministic
 * fallback from `createdAt` (legacy items), else Sunday (7).
 * For non-weekly items: returns null.
 */
export function getItemWeekday(item: Pick<LocalTrackerItem, "cadence" | "fieldSchema" | "createdAt">): IsoWeekday | null {
  if (item.cadence !== "weekly") return null;
  const raw = item.fieldSchema?.weekday;
  if (isValidWeekday(raw)) return raw;
  return weekdayFromCreatedAt(item.createdAt);
}

/** Optional `fieldSchema.startDate` (`YYYY-MM-DD`), or null when unset/invalid. */
export function getItemStartDate(
  item: Pick<LocalTrackerItem, "fieldSchema">,
): DateStr | null {
  const raw = item.fieldSchema?.startDate;
  return isValidDateStr(raw) ? raw : null;
}

/**
 * Whether the item should appear on the given calendar date.
 * Respects weekly `weekday` and optional `startDate`. When `hasEntry` is true,
 * an already-logged entry is never hidden by `startDate`.
 */
export function isItemShownOnDate(
  item: Pick<LocalTrackerItem, "cadence" | "fieldSchema" | "createdAt">,
  dateStr: DateStr,
  options?: { hasEntry?: boolean },
): boolean {
  const startDate = getItemStartDate(item);
  if (startDate && dateStr < startDate && !options?.hasEntry) {
    return false;
  }
  if (item.cadence !== "weekly") return true;
  const weekday = getItemWeekday(item);
  if (weekday == null) return true;
  return weekday === isoWeekdayFromDateStr(dateStr);
}

/** Merge (or clear) weekday into an existing fieldSchema. */
export function withItemWeekday(
  fieldSchema: Record<string, unknown>,
  cadence: LocalTrackerItem["cadence"],
  weekday: number | null | undefined,
): Record<string, unknown> {
  const next = { ...fieldSchema };
  if (cadence === "weekly" && isValidWeekday(weekday)) {
    next.weekday = weekday;
  } else if (cadence !== "weekly") {
    delete next.weekday;
  }
  return next;
}

/**
 * Merge (or clear) startDate into an existing fieldSchema.
 * Pass `null` or `""` to clear. Invalid dates are ignored (schema unchanged).
 */
export function withItemStartDate(
  fieldSchema: Record<string, unknown>,
  startDate: string | null | undefined,
): Record<string, unknown> {
  const next = { ...fieldSchema };
  if (startDate == null || startDate === "") {
    delete next.startDate;
    return next;
  }
  if (isValidDateStr(startDate)) {
    next.startDate = startDate;
  }
  return next;
}

/**
 * Sanitize opaque fieldSchema for API writes: keep a real YYYY-MM-DD startDate
 * or strip an invalid/empty one; leave other keys intact.
 */
export function sanitizeFieldSchema(
  fieldSchema: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const next = { ...(fieldSchema || {}) };
  if (!("startDate" in next)) return next;
  if (next.startDate == null || next.startDate === "") {
    delete next.startDate;
    return next;
  }
  if (!isValidDateStr(next.startDate)) {
    delete next.startDate;
  }
  return next;
}
