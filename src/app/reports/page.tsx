"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FloatingNav } from "@/components/calendar/FloatingNav";
import { useApp } from "@/components/common/AppProvider";
import {
  buildGlobalMarkdownReport,
  copyMarkdown,
  downloadMarkdown,
} from "@/lib/analytics/export-md";
import { analyzeItem } from "@/lib/analytics/compute";
import { listEntriesInRange, listItems } from "@/lib/local/items";
import { listWeatherForDates } from "@/lib/local/weather-cache";
import { lastNDays, todayStr } from "@/lib/utils/date";
import type { LocalDailyWeather, LocalTrackerEntry, LocalTrackerItem } from "@/lib/types";

export default function ReportsPage() {
  const { ready, account } = useApp();
  const [items, setItems] = useState<LocalTrackerItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [start, setStart] = useState(lastNDays(30)[0]);
  const [end, setEnd] = useState(todayStr());
  const [entries, setEntries] = useState<LocalTrackerEntry[]>([]);
  const [weather, setWeather] = useState<LocalDailyWeather[]>([]);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!ready) return;
    void listItems().then((its) => {
      setItems(its);
      setSelected(its.map((i) => i.id));
    });
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    void (async () => {
      const ents = await listEntriesInRange(start, end, selected);
      setEntries(ents);
      const dates = Array.from(new Set(ents.map((e) => e.entryDate)));
      // also include full range days for weather overview
      const allDates = lastNDays(
        Math.max(
          1,
          Math.ceil(
            (new Date(end).getTime() - new Date(start).getTime()) / 86400000,
          ) + 1,
        ),
        end,
      ).filter((d) => d >= start && d <= end);
      setWeather(await listWeatherForDates(allDates.length ? allDates : dates));
    })();
  }, [ready, start, end, selected]);

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function build() {
    const picked = items.filter((i) => selected.includes(i.id));
    return buildGlobalMarkdownReport({
      start,
      end,
      items: picked,
      entries: entries.filter((e) => selected.includes(e.itemId)),
      weather,
    });
  }

  return (
    <div className="page-scroll safe-top" style={{ paddingBottom: 120 }}>
      <header className="cal-header">
        <Link href="/" className="pill-btn">
          ← 日历
        </Link>
        <div className="flex gap-2">
          <button
            className="pill-btn"
            onClick={async () => {
              await copyMarkdown(build());
              setToast("已复制");
              setTimeout(() => setToast(""), 2000);
            }}
          >
            复制.md
          </button>
          <button
            className="pill-btn pill-accent"
            onClick={() => downloadMarkdown(`追踪宝综合报告-${start}_${end}.md`, build())}
          >
            导出.md
          </button>
        </div>
      </header>

      <div className="px-4">
        <h1 className="page-title">综合报告</h1>
        <p className="page-sub">
          {account?.defaultCity ? `${account.defaultCity} · ` : ""}
          选择范围与项目后一键导出
        </p>

        <div className="grid grid-cols-2 gap-2 mb-4">
          <div>
            <label className="label">开始</label>
            <input
              className="field"
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div>
            <label className="label">结束</label>
            <input
              className="field"
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>
        </div>

        <h2 className="section-title">选择项目</h2>
        <div className="flex flex-wrap gap-2 mb-4">
          {items.map((i) => (
            <button
              key={i.id}
              className={`chip ${selected.includes(i.id) ? "chip-on" : ""}`}
              onClick={() => toggle(i.id)}
            >
              {i.icon} {i.name}
            </button>
          ))}
        </div>

        <h2 className="section-title">摘要总览</h2>
        <div className="space-y-2 mb-6">
          {items
            .filter((i) => selected.includes(i.id))
            .map((item) => {
              const stats = analyzeItem(
                item,
                entries.filter((e) => e.itemId === item.id),
                "all",
              );
              return (
                <div key={item.id} className="list-card">
                  <div>
                    <div className="font-medium">
                      {item.icon} {item.name}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-1">
                      {stats.count} 次 · 覆盖 {stats.coverage}% · 连续 {stats.streak}
                      {stats.average != null ? ` · 均值 ${stats.average.toFixed(1)}` : ""}
                    </div>
                  </div>
                </div>
              );
            })}
          {!selected.length && (
            <p className="text-sm text-[var(--text-secondary)]">请至少选择一个项目</p>
          )}
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}
      <FloatingNav />
    </div>
  );
}
