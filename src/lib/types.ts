import type { AppLocale } from "@/lib/i18n/locales";

export type ThemeMode = "system" | "light" | "dark";
/** All-day strip layout: A wrap | B visible scrollbar | C hidden scrollbar (default). */
export type AllDayStripLayout = "wrap" | "scroll_bar" | "scroll_clean";
export type { AppLocale };
export type Cadence = "daily" | "weekly" | "monthly";
export type DisplayZone = "all_day" | "timeline";
export type FieldType =
  | "time_blocks"
  | "number"
  | "rating"
  | "boolean_check"
  | "tags"
  | "text"
  | "composite";
export type InputMethod = "text" | "voice" | "import";

export interface WeeklyReminderRule {
  weekday: number; // 1=Mon ... 7=Sun
  time: string;
}

export interface MonthlyReminderRule {
  day: number;
  time: string;
}

export interface LocalAccount {
  id: string;
  token: string;
  timezone: string;
  theme: ThemeMode;
  locale: AppLocale;
  defaultCity: string | null;
  defaultLat: number | null;
  defaultLon: number | null;
  reminderDailyTime: string | null;
  reminderWeeklyRule: WeeklyReminderRule | null;
  reminderMonthlyRule: MonthlyReminderRule | null;
  createdAt: string;
  updatedAt: string;
  lastSyncedAt: string | null;
}

export interface LocalTrackerItem {
  id: string;
  accountId: string;
  name: string;
  icon: string;
  color: string;
  cadence: Cadence;
  displayZone: DisplayZone;
  fieldType: FieldType;
  /**
   * Opaque JSON.
   * Weekly items store `weekday: 1..7` (Mon=1 … Sun=7).
   * Optional `startDate: "YYYY-MM-DD"` hides the item on earlier calendar dates
   * (except days that already have a logged entry).
   */
  fieldSchema: Record<string, unknown>;
  defaultTime: string | null;
  isRecurring: boolean;
  sortOrder: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TimeBlock {
  start: string;
  end: string;
}

export interface LocalTrackerEntry {
  id: string;
  accountId: string;
  itemId: string;
  entryDate: string;
  valueJson: Record<string, unknown>;
  note: string | null;
  inputMethod: InputMethod;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocalDailyWeather {
  id: string;
  accountId: string;
  weatherDate: string;
  city: string;
  weatherCode: number;
  weatherLabel: string;
  tempMin: number | null;
  tempMax: number | null;
  tempAvg: number | null;
  humidityAvg: number | null;
  fetchedAt: string;
}

export interface SyncPayload {
  account?: Partial<LocalAccount> & { id: string };
  items?: LocalTrackerItem[];
  entries?: LocalTrackerEntry[];
  weather?: LocalDailyWeather[];
}

export interface SyncResponse {
  account: Omit<LocalAccount, "token" | "lastSyncedAt">;
  items: LocalTrackerItem[];
  entries: LocalTrackerEntry[];
  weather: LocalDailyWeather[];
  serverTime: string;
}
