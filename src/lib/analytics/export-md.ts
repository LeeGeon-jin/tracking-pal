import type { LocalDailyWeather, LocalTrackerEntry, LocalTrackerItem } from "@/lib/types";
import { analyzeItem, extractNumeric, type RangeKey } from "./compute";
import { weatherEmoji } from "@/lib/weather/labels";

function fmtNum(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

function entrySummary(item: LocalTrackerItem, entry: LocalTrackerEntry): string {
  const v = entry.valueJson;
  switch (item.fieldType) {
    case "time_blocks": {
      const blocks = (v.blocks as { start: string; end: string }[]) || [];
      const total = extractNumeric(entry, item);
      const quality = v.quality != null ? `，质量 ${v.quality}` : "";
      return `${blocks.map((b) => `${b.start}-${b.end}`).join("；") || "—"}（${fmtNum(total, 0)} 分钟${quality}）`;
    }
    case "number":
      return `${fmtNum(Number(v.value))} ${item.fieldSchema.unit || v.unit || ""}`.trim();
    case "rating":
      return `${v.score ?? "—"} / ${v.max ?? item.fieldSchema.max ?? 5}`;
    case "boolean_check":
      return v.checked ? `✓ ${v.time || ""}`.trim() : "未完成";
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
}): string {
  const { item, entries, weather, range } = opts;
  const stats = analyzeItem(item, entries, range);
  const wmap = new Map(weather.map((w) => [w.weatherDate, w]));
  const lines: string[] = [];
  lines.push(`# ${item.icon} ${item.name} — 追踪报告`);
  lines.push("");
  lines.push(`> 生成时间：${new Date().toLocaleString("zh-CN")}`);
  lines.push(`> 范围：${range}`);
  lines.push("");
  lines.push("## 摘要");
  lines.push("");
  lines.push(`- 记录次数：${stats.count}`);
  lines.push(`- 覆盖率：${stats.coverage}%`);
  lines.push(`- 当前连续：${stats.streak} 天`);
  if (stats.average != null) lines.push(`- 均值：${fmtNum(stats.average)}`);
  if (stats.total != null) lines.push(`- 累计：${fmtNum(stats.total)}`);
  lines.push("");
  lines.push("## 明细");
  lines.push("");
  lines.push("| 日期 | 记录 | 天气 | 气温 | 湿度 | 备注 |");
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
    const weather = w
      ? `${weatherEmoji(w.weatherCode)} ${w.weatherLabel}`
      : "—";
    lines.push(
      `| ${e.entryDate} | ${entrySummary(item, e).replace(/\|/g, "/")} | ${weather} | ${temp} | ${humidity} | ${(e.note || "—").replace(/\|/g, "/")} |`,
    );
  }
  lines.push("");
  lines.push("---");
  lines.push("由「长期追踪宝 · Tracking Pal」导出");
  return lines.join("\n");
}

export function buildGlobalMarkdownReport(opts: {
  start: string;
  end: string;
  items: LocalTrackerItem[];
  entries: LocalTrackerEntry[];
  weather: LocalDailyWeather[];
}): string {
  const { start, end, items, entries, weather } = opts;
  const lines: string[] = [];
  lines.push("# 长期追踪宝 · 综合报告");
  lines.push("");
  lines.push(`> 时间范围：${start} ~ ${end}`);
  lines.push(`> 生成时间：${new Date().toLocaleString("zh-CN")}`);
  lines.push("");
  lines.push("## 环境总览");
  lines.push("");
  if (!weather.length) {
    lines.push("暂无天气数据。");
  } else {
    const temps = weather.map((w) => w.tempAvg).filter((n): n is number => n != null);
    const hum = weather.map((w) => w.humidityAvg).filter((n): n is number => n != null);
    lines.push(
      `- 均温：${fmtNum(temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null)}°C`,
    );
    lines.push(
      `- 平均湿度：${fmtNum(hum.length ? hum.reduce((a, b) => a + b, 0) / hum.length : null)}%`,
    );
    lines.push(`- 覆盖天数：${weather.length}`);
  }
  lines.push("");
  lines.push("## 各项目摘要");
  lines.push("");
  for (const item of items) {
    const itemEntries = entries.filter((e) => e.itemId === item.id);
    const stats = analyzeItem(item, itemEntries, "all");
    lines.push(`### ${item.icon} ${item.name}`);
    lines.push("");
    lines.push(
      `- 记录 ${stats.count} 次 · 覆盖率 ${stats.coverage}% · 连续 ${stats.streak} 天` +
        (stats.average != null ? ` · 均值 ${fmtNum(stats.average)}` : "") +
        (stats.total != null ? ` · 累计 ${fmtNum(stats.total)}` : ""),
    );
    lines.push("");
  }

  lines.push("## 按日归档");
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
        `${weatherEmoji(w.weatherCode)} ${w.weatherLabel} · ${fmtNum(w.tempMin, 0)}~${fmtNum(w.tempMax, 0)}°C · 湿度 ${fmtNum(w.humidityAvg, 0)}%`,
      );
    }
    lines.push("");
    for (const e of entries.filter((x) => x.entryDate === date)) {
      const item = itemMap.get(e.itemId);
      if (!item) continue;
      lines.push(`- **${item.icon} ${item.name}**：${entrySummary(item, e)}${e.note ? ` — ${e.note}` : ""}`);
    }
    lines.push("");
  }
  lines.push("---");
  lines.push("由「长期追踪宝 · Tracking Pal」导出");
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
