CREATE TABLE IF NOT EXISTS "accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "token_hash" text NOT NULL UNIQUE,
  "timezone" text DEFAULT 'UTC' NOT NULL,
  "theme" text DEFAULT 'system' NOT NULL,
  "locale" text DEFAULT 'en' NOT NULL,
  "default_city" text,
  "default_lat" double precision,
  "default_lon" double precision,
  "reminder_daily_time" text,
  "reminder_weekly_rule" jsonb,
  "reminder_monthly_rule" jsonb,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "tracker_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
  "name" text NOT NULL,
  "icon" text DEFAULT '📌' NOT NULL,
  "color" text DEFAULT '#0A84FF' NOT NULL,
  "cadence" text DEFAULT 'daily' NOT NULL,
  "display_zone" text DEFAULT 'all_day' NOT NULL,
  "field_type" text NOT NULL,
  "field_schema" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "default_time" text,
  "is_recurring" boolean DEFAULT false NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "is_archived" boolean DEFAULT false NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "tracker_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
  "item_id" uuid NOT NULL REFERENCES "tracker_items"("id") ON DELETE cascade,
  "entry_date" date NOT NULL,
  "value_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "note" text,
  "input_method" text DEFAULT 'text' NOT NULL,
  "deleted_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "tracker_entries_account_date_idx" ON "tracker_entries" ("account_id","entry_date");
CREATE INDEX IF NOT EXISTS "tracker_entries_account_item_date_idx" ON "tracker_entries" ("account_id","item_id","entry_date");

CREATE TABLE IF NOT EXISTS "daily_weather" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
  "weather_date" date NOT NULL,
  "city" text NOT NULL,
  "weather_code" integer DEFAULT 0 NOT NULL,
  "weather_label" text DEFAULT 'Unknown' NOT NULL,
  "temp_min" real,
  "temp_max" real,
  "temp_avg" real,
  "humidity_avg" real,
  "fetched_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "daily_weather_account_date_uidx" ON "daily_weather" ("account_id","weather_date");

CREATE TABLE IF NOT EXISTS "push_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
  "endpoint" text NOT NULL,
  "p256dh" text NOT NULL,
  "auth" text NOT NULL,
  "user_agent" text,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_endpoint_uidx" ON "push_subscriptions" ("endpoint");

CREATE TABLE IF NOT EXISTS "reminder_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
  "cadence" text NOT NULL,
  "period_key" text NOT NULL,
  "sent_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "reminder_logs_account_cadence_period_uidx" ON "reminder_logs" ("account_id","cadence","period_key");
