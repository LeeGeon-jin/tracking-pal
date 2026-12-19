import type { AppLocale } from "@/lib/i18n/locales";
import { DEFAULT_LOCALE, isAppLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/messages/catalog";
import type { FieldType } from "@/lib/types";
import { weatherEmoji } from "@/lib/weather/labels";

/** Max octets per content line before folding (RFC 5545 §3.1). */
const MAX_LINE_OCTETS = 75;

export interface CalendarItem {
  id: string;
  name: string;
  icon: string;
  fieldType: FieldType | string;
  fieldSchema: Record<string, unknown>;
}

export interface CalendarEntry {
  id: string;
  itemId: string;
  entryDate: string;
  valueJson: Record<string, unknown>;
  note: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  deletedAt?: Date | string | null;
}

export interface CalendarWeather {
  weatherDate: string;
  city: string;
  weatherCode: number;
  tempMin: number | null;
  tempMax: number | null;
  tempAvg?: number | null;
  humidityAvg: number | null;
  fetchedAt?: Date | string;
}

export interface BuildCalendarFeedOptions {
  accountId: string;
  timezone?: string | null;
  locale?: string | null;
  entries: CalendarEntry[];
  items: CalendarItem[];
  weather?: CalendarWeather[];
  includeWeather?: boolean;
  now?: Date;
}

function encoder() {
  return new TextEncoder();
}

/** Escape TEXT property values per RFC 5545. */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n/g, "\\n")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\n");
}

/**
 * Fold a single content line so each physical line is ≤ 75 UTF-8 octets.
 * Continuation lines begin with a single SPACE (RFC 5545 §3.1).
 */
export function foldLine(line: string): string {
  const enc = encoder();
  const bytes = enc.encode(line);
  if (bytes.length <= MAX_LINE_OCTETS) return line;

  const parts: string[] = [];
  let offset = 0;
  let first = true;
  const decoder = new TextDecoder();

  while (offset < bytes.length) {
    const budget = first ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1; // leading space on continuations
    let end = Math.min(offset + budget, bytes.length);
    // Back up so we don't split a multi-byte UTF-8 sequence
    while (end > offset && (bytes[end] & 0xc0) === 0x80) end--;
    if (end === offset) end = Math.min(offset + budget, bytes.length); // pathological
    const chunk = decoder.decode(bytes.subarray(offset, end));
    parts.push(first ? chunk : ` ${chunk}`);
    offset = end;
    first = false;
  }
  return parts.join("\r\n");
}

export function formatIcsLines(lines: string[]): string {
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

export function formatDateValue(dateStr: string): string {
  return dateStr.replace(/-/g, "");
}

/** Exclusive next-day DATE value for all-day DTEND. */
export function nextDateValue(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + 1);
  return (
    `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}`
  );
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function parseTimeParts(time: string): { hh: number; mm: number; ss: number } | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = m[3] != null ? Number(m[3]) : 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
  return { hh, mm, ss };
}

/** Offset of `timeZone` at instant `date` (local_as_utc - actual_utc). */
function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = dtf.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour === "24" ? "0" : map.hour),
    Number(map.minute),
    Number(map.second),
  );
  return asUtc - date.getTime();
}

/**
 * Convert a wall-clock date+time in an IANA timezone to a UTC Date.
 * Accurate across DST when the local time exists.
 */
export function zonedLocalToUtc(
  dateStr: string,
  timeStr: string,
  timeZone: string,
): Date | null {
  const t = parseTimeParts(timeStr);
  if (!t) return null;
  const [y, mo, d] = dateStr.split("-").map(Number);
  if (!y || !mo || !d) return null;

  let utc = new Date(Date.UTC(y, mo - 1, d, t.hh, t.mm, t.ss));
  try {
    const offset = getTimeZoneOffsetMs(utc, timeZone);
    utc = new Date(Date.UTC(y, mo - 1, d, t.hh, t.mm, t.ss) - offset);
    const offset2 = getTimeZoneOffsetMs(utc, timeZone);
    if (offset2 !== offset) {
      utc = new Date(Date.UTC(y, mo - 1, d, t.hh, t.mm, t.ss) - offset2);
    }
    return utc;
  } catch {
    // Invalid IANA timezone — fall back to treating local as UTC
    return new Date(Date.UTC(y, mo - 1, d, t.hh, t.mm, t.ss));
  }
}

function toDate(value: Date | string | null | undefined, fallback: Date): Date {
  if (!value) return fallback;
  if (value instanceof Date) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? fallback : d;
}

function fmtNum(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

function resolveLocale(locale: string | null | undefined): AppLocale {
  if (locale && isAppLocale(locale)) return locale;
  return DEFAULT_LOCALE;
}

export function entryEventSummary(
  locale: AppLocale,
  item: CalendarItem,
  entry: CalendarEntry,
): string {
  const v = entry.valueJson;
  switch (item.fieldType) {
    case "time_blocks": {
      const blocks = (v.blocks as { start: string; end: string }[]) || [];
      const total = typeof v.totalMinutes === "number" ? v.totalMinutes : null;
      const quality = v.quality != null ? `, ${translate(locale, "md_quality")} ${v.quality}` : "";
      const ranges = blocks.map((b) => `${b.start}-${b.end}`).join("; ") || "—";
      return `${ranges}${total != null ? ` (${fmtNum(total, 0)} ${translate(locale, "md_minutes")}${quality})` : ""}`;
    }
    case "number":
      return `${fmtNum(Number(v.value))} ${String(item.fieldSchema.unit || v.unit || "")}`.trim();
    case "rating":
      return `${v.score ?? "—"}/${v.max ?? item.fieldSchema.max ?? 5}`;
    case "boolean_check":
      return v.checked ? `✓ ${v.time || ""}`.trim() : translate(locale, "md_incomplete");
    case "tags":
      return ((v.tags as string[]) || []).join(", ") || "—";
    case "text":
      return String(v.text || "—");
    case "composite": {
      const fields = (item.fieldSchema.fields as { key: string; label: string }[]) || [];
      return fields.map((f) => `${f.label}:${String(v[f.key] ?? "—")}`).join(" · ");
    }
    default:
      return JSON.stringify(v);
  }
}

function conciseSummary(item: CalendarItem, detail: string): string {
  return `${item.icon} ${item.name}: ${detail}`.trim();
}

function veventLines(props: {
  uid: string;
  dtstamp: string;
  lastModified: string;
  summary: string;
  description?: string;
  /** Timed UTC stamps or all-day DATE props already formatted */
  dtStartLine: string;
  dtEndLine: string;
}): string[] {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${props.uid}`,
    `DTSTAMP:${props.dtstamp}`,
    `LAST-MODIFIED:${props.lastModified}`,
    props.dtStartLine,
    props.dtEndLine,
    `SUMMARY:${escapeText(props.summary)}`,
  ];
  if (props.description) {
    lines.push(`DESCRIPTION:${escapeText(props.description)}`);
  }
  lines.push("END:VEVENT");
  return lines;
}

function allDayBounds(dateStr: string): { dtStartLine: string; dtEndLine: string } {
  return {
    dtStartLine: `DTSTART;VALUE=DATE:${formatDateValue(dateStr)}`,
    dtEndLine: `DTEND;VALUE=DATE:${nextDateValue(dateStr)}`,
  };
}

function timedBounds(
  start: Date,
  end: Date,
): { dtStartLine: string; dtEndLine: string } {
  return {
    dtStartLine: `DTSTART:${formatUtcStamp(start)}`,
    dtEndLine: `DTEND:${formatUtcStamp(end)}`,
  };
}

/** Emit VEVENT lines for one tracker entry (may be multiple for time_blocks). */
export function entryToVevents(
  entry: CalendarEntry,
  item: CalendarItem,
  opts: { timezone: string; locale: AppLocale; now: Date },
): string[][] {
  const stamp = formatUtcStamp(toDate(entry.updatedAt, opts.now));
  const created = formatUtcStamp(toDate(entry.createdAt, opts.now));
  const detail = entryEventSummary(opts.locale, item, entry);
  const summary = conciseSummary(item, detail);
  const description = [detail, entry.note].filter(Boolean).join("\n");
  const v = entry.valueJson;

  if (item.fieldType === "time_blocks") {
    const blocks = (v.blocks as { start?: string; end?: string }[]) || [];
    const events: string[][] = [];
    blocks.forEach((block, idx) => {
      if (!block?.start || !block?.end) return;
      let endDate = entry.entryDate;
      const startParts = parseTimeParts(block.start);
      const endParts = parseTimeParts(block.end);
      if (!startParts || !endParts) return;
      // Overnight: end <= start crosses midnight
      const startMins = startParts.hh * 60 + startParts.mm;
      const endMins = endParts.hh * 60 + endParts.mm;
      if (endMins <= startMins) endDate = addDays(entry.entryDate, 1);

      const startUtc = zonedLocalToUtc(entry.entryDate, block.start, opts.timezone);
      const endUtc = zonedLocalToUtc(endDate, block.end, opts.timezone);
      if (!startUtc || !endUtc) return;

      const bounds = timedBounds(startUtc, endUtc);
      events.push(
        veventLines({
          uid: `block-${entry.id}-${idx}@tracking-pal`,
          dtstamp: created,
          lastModified: stamp,
          summary,
          description,
          ...bounds,
        }),
      );
    });
    return events;
  }

  if (item.fieldType === "boolean_check") {
    const time = typeof v.time === "string" && v.time.trim() ? v.time.trim() : null;
    if (time) {
      const startUtc = zonedLocalToUtc(entry.entryDate, time, opts.timezone);
      if (startUtc) {
        const endUtc = new Date(startUtc.getTime() + 15 * 60 * 1000);
        return [
          veventLines({
            uid: `entry-${entry.id}@tracking-pal`,
            dtstamp: created,
            lastModified: stamp,
            summary,
            description,
            ...timedBounds(startUtc, endUtc),
          }),
        ];
      }
    }
    // No explicit time → all-day
    return [
      veventLines({
        uid: `entry-${entry.id}@tracking-pal`,
        dtstamp: created,
        lastModified: stamp,
        summary,
        description,
        ...allDayBounds(entry.entryDate),
      }),
    ];
  }

  // rating, number, tags, text, composite, unknown → all-day
  return [
    veventLines({
      uid: `entry-${entry.id}@tracking-pal`,
      dtstamp: created,
      lastModified: stamp,
      summary,
      description,
      ...allDayBounds(entry.entryDate),
    }),
  ];
}

export function weatherEventSummary(w: CalendarWeather): string {
  const emoji = weatherEmoji(w.weatherCode);
  const temp =
    w.tempMin != null && w.tempMax != null
      ? `${fmtNum(w.tempMin, 0)}~${fmtNum(w.tempMax, 0)}°C`
      : w.tempAvg != null
        ? `${fmtNum(w.tempAvg, 0)}°C`
        : "—";
  const humidity = w.humidityAvg != null ? `${fmtNum(w.humidityAvg, 0)}%` : null;
  const parts = [emoji, temp];
  if (humidity) parts.push(humidity);
  if (w.city) parts.push(w.city);
  // "🌧️ 16~24°C · 73% · Parramatta, NSW"
  return `${parts[0]} ${parts.slice(1).join(" · ")}`;
}

export function weatherToVevent(
  w: CalendarWeather,
  accountId: string,
  now: Date,
): string[] {
  const stamp = formatUtcStamp(toDate(w.fetchedAt, now));
  return veventLines({
    uid: `weather-${accountId}-${w.weatherDate}@tracking-pal`,
    dtstamp: stamp,
    lastModified: stamp,
    summary: weatherEventSummary(w),
    description: weatherEventSummary(w),
    ...allDayBounds(w.weatherDate),
  });
}

/** Build a full RFC 5545 VCALENDAR body (CRLF, folded). */
export function buildCalendarFeed(opts: BuildCalendarFeedOptions): string {
  const timezone = opts.timezone || "UTC";
  const locale = resolveLocale(opts.locale);
  const now = opts.now ?? new Date();
  const includeWeather = opts.includeWeather !== false;
  const itemMap = new Map(opts.items.map((i) => [i.id, i]));

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tracking Pal//Calendar Feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Tracking Pal",
    `X-WR-TIMEZONE:${timezone}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];

  for (const entry of opts.entries) {
    if (entry.deletedAt) continue;
    const item = itemMap.get(entry.itemId);
    if (!item) continue;
    for (const event of entryToVevents(entry, item, { timezone, locale, now })) {
      lines.push(...event);
    }
  }

  if (includeWeather) {
    for (const w of opts.weather || []) {
      lines.push(...weatherToVevent(w, opts.accountId, now));
    }
  }

  lines.push("END:VCALENDAR");
  return formatIcsLines(lines);
}
