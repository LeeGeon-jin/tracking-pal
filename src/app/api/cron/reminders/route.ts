import { and, eq, isNull } from "drizzle-orm";
import * as webpush from "web-push";
import { getDb, hasDatabaseUrl } from "@/lib/db";
import {
  accounts,
  pushSubscriptions,
  reminderLogs,
  trackerEntries,
  trackerItems,
} from "@/lib/db/schema";
import { dbUnavailable, jsonError } from "@/lib/api/auth";
import { periodKeyForCadence } from "@/lib/utils/date";
import { isAppLocale, type AppLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/messages/catalog";

export const runtime = "nodejs";

function authorizeCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = req.headers.get("authorization");
  if (header === `Bearer ${secret}`) return true;
  const url = new URL(req.url);
  return url.searchParams.get("secret") === secret;
}

function localParts(timezone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
  const weekdayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return {
    time: `${get("hour")}:${get("minute")}`,
    weekday: weekdayMap[get("weekday")] || 1,
    day: Number(get("day")),
    dateStr: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

function inWindow(target: string, current: string, windowMinutes = 15): boolean {
  const [th, tm] = target.split(":").map(Number);
  const [ch, cm] = current.split(":").map(Number);
  const t = th * 60 + tm;
  const c = ch * 60 + cm;
  return c >= t && c < t + windowMinutes;
}

export async function GET(req: Request) {
  if (!authorizeCron(req)) return jsonError("Unauthorized", 401);
  if (!hasDatabaseUrl()) return dbUnavailable();

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    return Response.json({ ok: false, reason: "VAPID keys not configured", sent: 0 });
  }

  webpush.setVapidDetails("mailto:tracking-pal@example.com", publicKey, privateKey);

  const db = getDb();
  const allAccounts = await db.select().from(accounts);
  let sent = 0;

  for (const account of allAccounts) {
    const local = localParts(account.timezone || "UTC");
    const cadences: Array<"daily" | "weekly" | "monthly"> = [];

    if (account.reminderDailyTime && inWindow(account.reminderDailyTime, local.time)) {
      cadences.push("daily");
    }
    const weekly = account.reminderWeeklyRule as { weekday: number; time: string } | null;
    if (weekly?.time && weekly.weekday === local.weekday && inWindow(weekly.time, local.time)) {
      cadences.push("weekly");
    }
    const monthly = account.reminderMonthlyRule as { day: number; time: string } | null;
    if (monthly?.time && monthly.day === local.day && inWindow(monthly.time, local.time)) {
      cadences.push("monthly");
    }

    if (!cadences.length) continue;

    const items = await db
      .select()
      .from(trackerItems)
      .where(and(eq(trackerItems.accountId, account.id), eq(trackerItems.isArchived, false)));

    const subs = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.accountId, account.id));

    if (!subs.length) continue;

    for (const cadence of cadences) {
      const periodKey = periodKeyForCadence(cadence, new Date(`${local.dateStr}T12:00:00`));
      const already = await db
        .select()
        .from(reminderLogs)
        .where(
          and(
            eq(reminderLogs.accountId, account.id),
            eq(reminderLogs.cadence, cadence),
            eq(reminderLogs.periodKey, periodKey),
          ),
        )
        .limit(1);
      if (already[0]) continue;

      const cadenceItems = items.filter((i) => i.cadence === cadence);
      if (!cadenceItems.length) continue;

      // Check if any item missing an entry for today (daily) / period
      let pending = 0;
      for (const item of cadenceItems) {
        const entry = await db
          .select()
          .from(trackerEntries)
          .where(
            and(
              eq(trackerEntries.accountId, account.id),
              eq(trackerEntries.itemId, item.id),
              eq(trackerEntries.entryDate, local.dateStr),
              isNull(trackerEntries.deletedAt),
            ),
          )
          .limit(1);
        if (!entry[0]) pending += 1;
      }
      if (pending === 0) continue;

      const loc: AppLocale =
        account.locale && isAppLocale(account.locale) ? account.locale : "en";
      const title = translate(loc, "push_title");
      const bodyText =
        cadence === "daily"
          ? translate(loc, "push_daily", { n: pending })
          : cadence === "weekly"
            ? translate(loc, "push_weekly", { n: pending })
            : translate(loc, "push_monthly", { n: pending });

      for (const sub of subs) {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            JSON.stringify({ title, body: bodyText, url: "/" }),
          );
          sent += 1;
        } catch {
          /* subscription may be expired */
        }
      }

      await db.insert(reminderLogs).values({
        accountId: account.id,
        cadence,
        periodKey,
        sentAt: new Date(),
      });
    }
  }

  return Response.json({ ok: true, sent });
}
