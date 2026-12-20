"use client";

import Link from "next/link";
import { endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import {
  buildGlobalMarkdownReport,
  copyMarkdown,
  downloadMarkdown,
} from "@/lib/analytics/export-md";
import {
  analyzeItemInDateRange,
  computeCrossItemOverview,
} from "@/lib/analytics/compute";
import { listEntriesInRange, listItems } from "@/lib/local/items";
import { listWeatherForDates } from "@/lib/local/weather-cache";
import { lastNDays, todayStr, toDateStr } from "@/lib/utils/date";
import type { LocalDailyWeather, LocalTrackerEntry, LocalTrackerItem } from "@/lib/types";

type PeriodKind = "week" | "month" | "custom";

function rangeForPeriod(kind: PeriodKind, customStart: string, customEnd: string) {
  const today = new Date();
  if (kind === "week") {
    const start = startOfWeek(today, { weekStartsOn: 1 });
    const end = endOfWeek(today, { weekStartsOn: 1 });
    return { start: toDateStr(start), end: toDateStr(end) };
  }
  if (kind === "month") {
    return { start: toDateStr(startOfMonth(today)), end: toDateStr(endOfMonth(today)) };
  }
  return { start: customStart, end: customEnd };
}

export default function ReportsPage() {
  const { ready, account } = useApp();
  const { t, locale } = useI18n();
  const [items, setItems] = useState<LocalTrackerItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [period, setPeriod] = useState<PeriodKind>("week");
  const [customStart, setCustomStart] = useState(lastNDays(30)[0]);
  const [customEnd, setCustomEnd] = useState(todayStr());
  const [entries, setEntries] = useState<LocalTrackerEntry[]>([]);
  const [weather, setWeather] = useState<LocalDailyWeather[]>([]);
  const [toast, setToast] = useState("");

  const { start, end } = useMemo(
    () => rangeForPeriod(period, customStart, customEnd),
    [period, customStart, customEnd],
  );

  useEffect(() => {
    if (!ready) return;
    void listItems().then((its) => {
      const active = its.filter((i) => !i.isArchived);
      setItems(active);
      setSelected(active.map((i) => i.id));
    });
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    void (async () => {
      const ents = await listEntriesInRange(start, end, selected);
      setEntries(ents);
      const dates = Array.from(new Set(ents.map((e) => e.entryDate)));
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

  const picked = useMemo(
    () => items.filter((i) => selected.includes(i.id)),
    [items, selected],
  );

  const overview = useMemo(
    () => computeCrossItemOverview(picked, entries, start, end),
    [picked, entries, start, end],
  );

  function build() {
    return buildGlobalMarkdownReport({
      start,
      end,
      items: picked,
      entries: entries.filter((e) => selected.includes(e.itemId)),
      weather,
      locale,
    });
  }

  function exportFullMd() {
    downloadMarkdown(`tracking-pal-report-${start}_${end}.md`, build());
    setToast(t("reports_export_ok"));
    setTimeout(() => setToast(""), 2000);
  }

  return (
    <div className="page-scroll safe-top">
      <header className="cal-header">
        <Link href="/" className="pill-btn" title={t("calendar")}>
          <span className="pill-btn-label">← {t("calendar")}</span>
        </Link>
        <div className="cal-header-actions" style={{ minWidth: 0 }}>
          <button
            type="button"
            className="pill-btn"
            onClick={async () => {
              await copyMarkdown(build());
              setToast(t("copied"));
              setTimeout(() => setToast(""), 2000);
            }}
          >
            <span className="pill-btn-label">{t("copy_md")}</span>
          </button>
        </div>
      </header>

      <div className="px-4" style={{ minWidth: 0 }}>
        <h1 className="page-title">{t("reports_title")}</h1>
        <p className="page-sub" style={{ overflowWrap: "anywhere" }}>
          {account?.defaultCity ? `${account.defaultCity} · ` : ""}
          {t("reports_sub")}
        </p>

        <h2 className="section-title">{t("reports_period")}</h2>
        <div className="flex flex-wrap gap-2 mb-3" style={{ minWidth: 0 }}>
          {(
            [
              ["week", "reports_period_week"],
              ["month", "reports_period_month"],
              ["custom", "reports_period_custom"],
            ] as const
          ).map(([value, labelKey]) => (
            <button
              key={value}
              type="button"
              className={`chip ${period === value ? "chip-on" : ""}`}
              onClick={() => setPeriod(value)}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>

        {period === "custom" && (
          <div className="grid grid-cols-2 gap-2 mb-4" style={{ minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <label className="label">{t("start")}</label>
              <input
                className="field"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
            </div>
            <div style={{ minWidth: 0 }}>
              <label className="label">{t("end")}</label>
              <input
                className="field"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </div>
          </div>
        )}

        {period !== "custom" && (
          <p className="text-xs text-[var(--text-secondary)] mb-4">
            {start} → {end}
          </p>
        )}

        <button
          type="button"
          className="pill-btn pill-accent w-full justify-center mb-6"
          disabled={!picked.length}
          onClick={exportFullMd}
        >
          {t("reports_export_full")}
        </button>

        <h2 className="section-title">{t("pick_items")}</h2>
        <div className="flex flex-wrap gap-2 mb-4" style={{ minWidth: 0 }}>
          {items.map((i) => (
            <button
              key={i.id}
              type="button"
              className={`chip ${selected.includes(i.id) ? "chip-on" : ""}`}
              style={{ maxWidth: "100%", minWidth: 0 }}
              onClick={() => toggle(i.id)}
            >
              <span className="truncate">
                {i.icon} {i.name}
              </span>
            </button>
          ))}
          {!items.length && (
            <p className="text-sm text-[var(--text-secondary)]">{t("reports_no_active")}</p>
          )}
        </div>

        <h2 className="section-title">{t("reports_cross_overview")}</h2>
        {picked.length ? (
          <div
            className="list-card mb-4"
            style={{ flexDirection: "column", alignItems: "stretch", minWidth: 0 }}
          >
            <div className="font-medium">{t("reports_overall_activity")}</div>
            <div
              className="text-xs text-[var(--text-secondary)] mt-1"
              style={{ overflowWrap: "anywhere" }}
            >
              {t("reports_overall_line", {
                items: overview.activeItems,
                entries: overview.entryCount,
                coverage: overview.coverage,
              })}
            </div>
          </div>
        ) : (
          <p className="text-sm text-[var(--text-secondary)] mb-4">{t("pick_at_least_one")}</p>
        )}

        <h2 className="section-title">{t("summary_overview")}</h2>
        <div className="space-y-2 mb-6">
          {picked.map((item) => {
            const stats = analyzeItemInDateRange(
              item,
              entries.filter((e) => e.itemId === item.id),
              start,
              end,
            );
            const line =
              t("summary_line", {
                count: stats.count,
                coverage: stats.coverage,
                streak: stats.streak,
              }) +
              (stats.average != null
                ? t("summary_avg", { avg: stats.average.toFixed(1) })
                : "");
            return (
              <div
                key={item.id}
                className="list-card"
                style={{ minWidth: 0, alignItems: "flex-start" }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="font-medium truncate">
                    {item.icon} {item.name}
                  </div>
                  <div
                    className="text-xs text-[var(--text-secondary)] mt-1"
                    style={{ overflowWrap: "anywhere" }}
                  >
                    {line}
                  </div>
                  <Link
                    href={`/items/${item.id}`}
                    className="text-xs text-[var(--accent)] inline-block mt-2"
                  >
                    {t("reports_open_item")}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
