import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const accounts = pgTable("accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  timezone: text("timezone").notNull().default("UTC"),
  theme: text("theme").notNull().default("system"),
  locale: text("locale").notNull().default("en"),
  defaultCity: text("default_city"),
  defaultLat: doublePrecision("default_lat"),
  defaultLon: doublePrecision("default_lon"),
  reminderDailyTime: text("reminder_daily_time"),
  reminderWeeklyRule: jsonb("reminder_weekly_rule").$type<{
    weekday: number;
    time: string;
  } | null>(),
  reminderMonthlyRule: jsonb("reminder_monthly_rule").$type<{
    day: number;
    time: string;
  } | null>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const trackerItems = pgTable("tracker_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("📌"),
  color: text("color").notNull().default("#0A84FF"),
  cadence: text("cadence").notNull().default("daily"),
  displayZone: text("display_zone").notNull().default("all_day"),
  fieldType: text("field_type").notNull(),
  fieldSchema: jsonb("field_schema").$type<Record<string, unknown>>().notNull().default({}),
  defaultTime: text("default_time"),
  isRecurring: boolean("is_recurring").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  isArchived: boolean("is_archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const trackerEntries = pgTable(
  "tracker_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => trackerItems.id, { onDelete: "cascade" }),
    entryDate: date("entry_date").notNull(),
    valueJson: jsonb("value_json").$type<Record<string, unknown>>().notNull().default({}),
    note: text("note"),
    inputMethod: text("input_method").notNull().default("text"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("tracker_entries_account_date_idx").on(t.accountId, t.entryDate),
    index("tracker_entries_account_item_date_idx").on(
      t.accountId,
      t.itemId,
      t.entryDate,
    ),
  ],
);

export const dailyWeather = pgTable(
  "daily_weather",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    weatherDate: date("weather_date").notNull(),
    city: text("city").notNull(),
    weatherCode: integer("weather_code").notNull().default(0),
    weatherLabel: text("weather_label").notNull().default("Unknown"),
    tempMin: real("temp_min"),
    tempMax: real("temp_max"),
    tempAvg: real("temp_avg"),
    humidityAvg: real("humidity_avg"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("daily_weather_account_date_uidx").on(t.accountId, t.weatherDate)],
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("push_subscriptions_endpoint_uidx").on(t.endpoint)],
);

export const reminderLogs = pgTable(
  "reminder_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    cadence: text("cadence").notNull(),
    periodKey: text("period_key").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("reminder_logs_account_cadence_period_uidx").on(
      t.accountId,
      t.cadence,
      t.periodKey,
    ),
  ],
);

export type Account = typeof accounts.$inferSelect;
export type TrackerItem = typeof trackerItems.$inferSelect;
export type TrackerEntry = typeof trackerEntries.$inferSelect;
export type DailyWeather = typeof dailyWeather.$inferSelect;
