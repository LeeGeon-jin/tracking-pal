import type { LocalDailyWeather, LocalTrackerEntry, LocalTrackerItem } from "@/lib/types";
import type { AppLocale } from "@/lib/i18n/locales";
import { formatDateTime } from "@/lib/i18n/format";
import { translate, type MessageKey } from "@/lib/i18n/messages/catalog";
import { weatherEmoji, weatherLabelFromCode } from "@/lib/weather/labels";
import { analyzeItem, extractNumeric, type RangeKey } from "./compute";

function fmtNum(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

function tr(locale: AppLocale, key: MessageKey, vars?: Record<string, string | number>) {
  return translate(locale, key, vars);
}

function rangeLabel(locale: AppLocale, range: RangeKey): string {
  const map: Record<RangeKey, MessageKey> = {
    "7d": "range_7d",
    "30d": "range_30d",
    "90d": "range_90d",
    all: "range_all",
  };
  return tr(locale, map[range]);
}

function entrySummary(
  locale: AppLocale,
  item: LocalTrackerItem,
  entry: LocalTrackerEntry,
): string {
  const v = entry.valueJson;
  switch (item.fieldType) {
    case "time_blocks": {
      const blocks = (v.blocks as { start: string; end: string }[]) || [];
      const total = extractNumeric(entry, item);
      const quality =
        v.quality != null ? `, ${tr(locale, "md_quality")} ${v.quality}` : "";
      return `${blocks.map((b) => `${b.start}-${b.end}`).join("; ") || "—"} (${fmtNum(total, 0)} ${tr(locale, "md_minutes")}${quality})`;
    }
    case "number":
      return `${fmtNum(Number(v.value))} ${item.fieldSchema.unit || v.unit || ""}`.trim();
    case "rating":
      return `${v.score ?? "—"} / ${v.max ?? item.fieldSchema.max ?? 5}`;
    case "boolean_check":
      return v.checked ? `✓ ${v.time || ""}`.trim() : tr(locale, "md_incomplete");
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

export function buildItemMarkdownReport(opts: {
  item: LocalTrackerItem;
  entries: LocalTrackerEntry[];
  weather: LocalDailyWeather[];
  range: RangeKey;
  locale: AppLocale;
}): string {
  const { item, entries, weather, range, locale } = opts;
  const stats = analyzeItem(item, entries, range);
  const wmap = new Map(weather.map((w) => [w.weatherDate, w]));
  const lines: string[] = [];
  lines.push(`# ${item.icon} ${item.name} — ${tr(locale, "md_item_report")}`);
  lines.push("");
  lines.push(`> ${tr(locale, "md_generated")}: ${formatDateTime(new Date(), locale)}`);
  lines.push(`> ${tr(locale, "md_range")}: ${rangeLabel(locale, range)}`);
  lines.push("");
  lines.push(`## ${tr(locale, "md_summary")}`);
  lines.push("");
  lines.push(`- ${tr(locale, "md_count")}: ${stats.count}`);
  lines.push(`- ${tr(locale, "md_coverage")}: ${stats.coverage}%`);
  lines.push(`- ${tr(locale, "md_streak")}: ${stats.streak} ${tr(locale, "md_days")}`);
  if (stats.average != null) lines.push(`- ${tr(locale, "md_average")}: ${fmtNum(stats.average)}`);
  if (stats.total != null) lines.push(`- ${tr(locale, "md_total")}: ${fmtNum(stats.total)}`);
  lines.push("");
  lines.push(`## ${tr(locale, "md_details")}`);
  lines.push("");
  lines.push(
    `| ${tr(locale, "md_date")} | ${tr(locale, "md_record")} | ${tr(locale, "md_weather")} | ${tr(locale, "md_temp")} | ${tr(locale, "md_humidity")} | ${tr(locale, "md_note")} |`,
  );
  lines.push("| --- | --- | --- | --- | --- | --- |");
  for (const e of analyzeItem(item, entries, range).series.length
    ? entries
        .filter((en) => stats.series.some((s) => s.date === en.entryDate))
        .sort((a, b) => b.entryDate.localeCompare(a.entryDate))
    : []) {
    const w = wmap.get(e.entryDate);
    const temp =
      w?.tempMin != null && w?.tempMax != null
        ? `${fmtNum(w.tempMin, 0)}~${fmtNum(w.tempMax, 0)}°C`
        : "—";
    const humidity = w?.humidityAvg != null ? `${fmtNum(w.humidityAvg, 0)}%` : "—";
    const weatherCell = w
      ? `${weatherEmoji(w.weatherCode)} ${weatherLabelFromCode(w.weatherCode, locale)}`
      : "—";
    lines.push(
      `| ${e.entryDate} | ${entrySummary(locale, item, e).replace(/\|/g, "/")} | ${weatherCell} | ${temp} | ${humidity} | ${(e.note || "—").replace(/\|/g, "/")} |`,
    );
  }
  lines.push("");
  lines.push("---");
  lines.push(tr(locale, "md_footer"));
  return lines.join("\n");
}

export function buildGlobalMarkdownReport(opts: {
  start: string;
  end: string;
  items: LocalTrackerItem[];
  entries: LocalTrackerEntry[];
  weather: LocalDailyWeather[];
  locale: AppLocale;
}): string {
  const { start, end, items, entries, weather, locale } = opts;
  const lines: string[] = [];
  lines.push(`# ${tr(locale, "md_global_title")}`);
  lines.push("");
  lines.push(`> ${tr(locale, "md_time_range")}: ${start} ~ ${end}`);
  lines.push(`> ${tr(locale, "md_generated")}: ${formatDateTime(new Date(), locale)}`);
  lines.push("");
  lines.push(`## ${tr(locale, "md_env")}`);
  lines.push("");
  if (!weather.length) {
    lines.push(tr(locale, "md_no_weather"));
  } else {
    const temps = weather.map((w) => w.tempAvg).filter((n): n is number => n != null);
    const hum = weather.map((w) => w.humidityAvg).filter((n): n is number => n != null);
    lines.push(
      `- ${tr(locale, "md_avg_temp")}: ${fmtNum(temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null)}°C`,
    );
    lines.push(
      `- ${tr(locale, "md_avg_humidity")}: ${fmtNum(hum.length ? hum.reduce((a, b) => a + b, 0) / hum.length : null)}%`,
    );
    lines.push(`- ${tr(locale, "md_weather_days")}: ${weather.length}`);
  }
  lines.push("");
  lines.push(`## ${tr(locale, "md_item_summaries")}`);
  lines.push("");
  for (const item of items) {
    const itemEntries = entries.filter((e) => e.itemId === item.id);
    const stats = analyzeItem(item, itemEntries, "all");
    lines.push(`### ${item.icon} ${item.name}`);
    lines.push("");
    lines.push(
      `- ${tr(locale, "md_count")} ${stats.count} · ${tr(locale, "md_coverage")} ${stats.coverage}% · ${tr(locale, "md_streak")} ${stats.streak} ${tr(locale, "md_days")}` +
        (stats.average != null ? ` · ${tr(locale, "md_average")} ${fmtNum(stats.average)}` : "") +
        (stats.total != null ? ` · ${tr(locale, "md_total")} ${fmtNum(stats.total)}` : ""),
    );
    lines.push("");
  }

  lines.push(`## ${tr(locale, "md_by_day")}`);
  lines.push("");
  const dates = Array.from(new Set(entries.map((e) => e.entryDate))).sort((a, b) =>
    b.localeCompare(a),
  );
  const itemMap = new Map(items.map((i) => [i.id, i]));
  const wmap = new Map(weather.map((w) => [w.weatherDate, w]));
  for (const date of dates) {
    const w = wmap.get(date);
    lines.push(`### ${date}`);
    if (w) {
      lines.push(
        `${weatherEmoji(w.weatherCode)} ${weatherLabelFromCode(w.weatherCode, locale)} · ${fmtNum(w.tempMin, 0)}~${fmtNum(w.tempMax, 0)}°C · ${tr(locale, "md_humidity")} ${fmtNum(w.humidityAvg, 0)}%`,
      );
    }
    lines.push("");
    for (const e of entries.filter((x) => x.entryDate === date)) {
      const item = itemMap.get(e.itemId);
      if (!item) continue;
      lines.push(
        `- **${item.icon} ${item.name}**: ${entrySummary(locale, item, e)}${e.note ? ` — ${e.note}` : ""}`,
      );
    }
    lines.push("");
  }
  lines.push("---");
  lines.push(tr(locale, "md_footer"));
  return lines.join("\n");
}

export function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function copyMarkdown(content: string) {
  await navigator.clipboard.writeText(content);
}