import { z } from "zod";
import { LOCALES } from "@/lib/i18n/locales";
import type {
  AllDayStripLayout,
  LocalAccount,
  LocalDailyWeather,
  LocalTrackerEntry,
  LocalTrackerItem,
} from "@/lib/types";

export const BACKUP_SCHEMA_VERSION = 1 as const;

const localeSchema = z.enum(LOCALES as unknown as [string, ...string[]]);

const weeklyReminderSchema = z.object({
  weekday: z.number().int().min(1).max(7),
  time: z.string().min(1),
});

const monthlyReminderSchema = z.object({
  day: z.number().int().min(1).max(31),
  time: z.string().min(1),
});

const preferencesSchema = z.object({
  timezone: z.string().min(1),
  theme: z.enum(["system", "light", "dark"]),
  locale: localeSchema,
  defaultCity: z.string().nullable(),
  defaultLat: z.number().nullable(),
  defaultLon: z.number().nullable(),
  reminderDailyTime: z.string().nullable(),
  reminderWeeklyRule: weeklyReminderSchema.nullable(),
  reminderMonthlyRule: monthlyReminderSchema.nullable(),
  allDayLayout: z.enum(["wrap", "scroll_bar", "scroll_clean"]).optional(),
});

const itemSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  name: z.string().min(1),
  icon: z.string(),
  color: z.string(),
  cadence: z.enum(["daily", "weekly", "monthly"]),
  displayZone: z.enum(["all_day", "timeline"]),
  fieldType: z.enum([
    "time_blocks",
    "number",
    "rating",
    "boolean_check",
    "tags",
    "text",
    "composite",
  ]),
  fieldSchema: z.record(z.string(), z.unknown()),
  defaultTime: z.string().nullable(),
  isRecurring: z.boolean(),
  sortOrder: z.number(),
  isArchived: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const entrySchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  itemId: z.string().min(1),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  valueJson: z.record(z.string(), z.unknown()),
  note: z.string().nullable(),
  inputMethod: z.enum(["text", "voice", "import"]),
  deletedAt: z.string().nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const weatherSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  weatherDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  city: z.string(),
  weatherCode: z.number(),
  weatherLabel: z.string(),
  tempMin: z.number().nullable(),
  tempMax: z.number().nullable(),
  tempAvg: z.number().nullable(),
  humidityAvg: z.number().nullable(),
  fetchedAt: z.string().min(1),
});

export const backupDocumentSchema = z.object({
  schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
  exportedAt: z.string().min(1),
  preferences: preferencesSchema,
  items: z.array(itemSchema),
  entries: z.array(entrySchema),
  weather: z.array(weatherSchema),
});

export type BackupDocument = z.infer<typeof backupDocumentSchema>;
export type BackupPreferences = z.infer<typeof preferencesSchema>;
export type ImportMode = "merge" | "overwrite";

export interface ImportSummary {
  mode: ImportMode;
  items: number;
  entries: number;
  weather: number;
  preferencesUpdated: boolean;
}

export function parseBackupJson(raw: unknown):
  | { ok: true; data: BackupDocument }
  | { ok: false; error: string } {
  const parsed = backupDocumentSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "Invalid or corrupted backup file" };
  }
  return { ok: true, data: parsed.data };
}

export function buildBackupDocument(opts: {
  account: LocalAccount;
  items: LocalTrackerItem[];
  entries: LocalTrackerEntry[];
  weather: LocalDailyWeather[];
  allDayLayout?: AllDayStripLayout;
  exportedAt?: string;
}): BackupDocument {
  const { account, items, entries, weather, allDayLayout } = opts;
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: opts.exportedAt || new Date().toISOString(),
    preferences: {
      timezone: account.timezone,
      theme: account.theme,
      locale: account.locale,
      defaultCity: account.defaultCity,
      defaultLat: account.defaultLat,
      defaultLon: account.defaultLon,
      reminderDailyTime: account.reminderDailyTime,
      reminderWeeklyRule: account.reminderWeeklyRule,
      reminderMonthlyRule: account.reminderMonthlyRule,
      ...(allDayLayout ? { allDayLayout } : {}),
    },
    items,
    entries,
    weather,
  };
}

export function backupFilename(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `tracking-pal-backup-${y}-${m}-${d}.json`;
}

/** Remap imported rows onto the current account id. */
export function remapBackupToAccount(
  data: BackupDocument,
  accountId: string,
): BackupDocument {
  return {
    ...data,
    items: data.items.map((i) => ({ ...i, accountId })),
    entries: data.entries.map((e) => ({ ...e, accountId })),
    weather: data.weather.map((w) => ({ ...w, accountId })),
  };
}
