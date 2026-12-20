"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { WeekdayPicker } from "@/components/common/WeekdayPicker";
import { weekdayLabels } from "@/lib/i18n/format";
import {
  analyzeItem,
  correlateWithWeather,
  type RangeKey,
} from "@/lib/analytics/compute";
import {
  buildItemMarkdownReport,
  copyMarkdown,
  downloadMarkdown,
} from "@/lib/analytics/export-md";
import { getItem, listEntriesForItem, upsertEntry, upsertItem } from "@/lib/local/items";
import { listWeatherForDates } from "@/lib/local/weather-cache";
import {
  getItemStartDate,
  getItemWeekday,
  type IsoWeekday,
  withItemStartDate,
  withItemWeekday,
} from "@/lib/utils/item-schedule";
import type { LocalDailyWeather, LocalTrackerEntry, LocalTrackerItem } from "@/lib/types";
import type { MessageKey } from "@/lib/i18n/messages/en";

const RANGE_KEYS: { key: RangeKey; labelKey: MessageKey }[] = [
  { key: "7d", labelKey: "range_7d" },
  { key: "30d", labelKey: "range_30d" },
  { key: "90d", labelKey: "range_90d" },
  { key: "all", labelKey: "range_all" },
];

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const { ready, refresh } = useApp();
  const { t, locale } = useI18n();
  const [item, setItem] = useState<LocalTrackerItem | null>(null);
  const [entries, setEntries] = useState<LocalTrackerEntry[]>([]);
  const [weather, setWeather] = useState<LocalDailyWeather[]>([]);
  const [range, setRange] = useState<RangeKey>("30d");
  const [toast, setToast] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editNote, setEditNote] = useState("");
  const [weekdaySaving, setWeekdaySaving] = useState(false);
  const [startDateSaving, setStartDateSaving] = useState(false);
  const [startDateDraft, setStartDateDraft] = useState("");
  const weekdays = useMemo(() => weekdayLabels(locale), [locale]);

  useEffect(() => {
    if (!ready || !params.id) return;
    void (async () => {
      const it = await getItem(params.id);
      setItem(it || null);
      if (!it) return;
      setStartDateDraft(getItemStartDate(it) || "");
      const ents = await listEntriesForItem(it.id);
      setEntries(ents);
      const dates = ents.map((e) => e.entryDate);
      setWeather(await listWeatherForDates(dates));
    })();
  }, [ready, params.id]);

  async function saveWeekday(weekday: IsoWeekday) {
    if (!item || item.cadence !== "weekly") return;
    setWeekdaySaving(true);
    try {
      const updated = await upsertItem({
        ...item,
        fieldSchema: withItemWeekday(item.fieldSchema, "weekly", weekday),
      });
      setItem(updated);
      await refresh();
      setToast(t("weekday_saved"));
      setTimeout(() => setToast(""), 2000);
    } finally {
      setWeekdaySaving(false);
    }
  }

  async function saveStartDate(next: string | null) {
    if (!item) return;
    setStartDateSaving(true);
    try {
      const updated = await upsertItem({
        ...item,
        fieldSchema: withItemStartDate(item.fieldSchema, next),
      });
      setItem(updated);
      setStartDateDraft(getItemStartDate(updated) || "");
      await refresh();
      setToast(t("start_date_saved"));
      setTimeout(() => setToast(""), 2000);
    } finally {
      setStartDateSaving(false);
    }
  }

  const stats = useMemo(
    () => (item ? analyzeItem(item, entries, range) : null),
    [item, entries, range],
  );
  const correlated = useMemo(
    () => (stats ? correlateWithWeather(stats.series, weather) : []),
    [stats, weather],
  );
  const itemWeekday = item ? getItemWeekday(item) : null;

  if (!ready) return <div className="page-loading">{t("loading_local")}</div>;
  if (!item) {
    return (
      <div className="page-scroll safe-top px-4">
        <Link href="/items" className="pill-btn">
          ← {t("back")}
        </Link>
        <p className="mt-6 text-[var(--text-secondary)]">{t("item_not_found")}</p>
      </div>
    );
  }

  async function exportMd() {
    if (!item || !stats) return;
    const md = buildItemMarkdownReport({ item, entries, weather, range, locale });
    downloadMarkdown(`${item.name}-report.md`, md);
  }

  async function copyMd() {
    if (!item) return;
    const md = buildItemMarkdownReport({ item, entries, weather, range, locale });
    await copyMarkdown(md);
    setToast(t("copied_clipboard"));
    setTimeout(() => setToast(""), 2000);
  }

  return (
    <div className="page-scroll safe-top">
      <header className="cal-header">
        <Link href="/items" className="pill-btn" title={t("items")}>
          <span className="pill-btn-label">← {t("items")}</span>
        </Link>
        <div className="cal-header-actions">
          <button type="button" className="pill-btn" onClick={() => void copyMd()}>
            <span className="pill-btn-label">{t("copy_md")}</span>
          </button>
          <button type="button" className="pill-btn pill-accent" onClick={() => void exportMd()}>
            <span className="pill-btn-label">{t("export_md")}</span>
          </button>
        </div>
      </header>

      <div className="px-4">
        <h1 className="page-title">
          <span style={{ color: item.color }}>{item.icon}</span> {item.name}
        </h1>
        <p className="page-sub">
          {item.cadence === "weekly" && itemWeekday
            ? `${t("cadence_weekly")} · ${weekdays[itemWeekday - 1]} · ${t("realtime_analytics")}`
            : t("realtime_analytics")}
        </p>

        {item.cadence === "weekly" ? (
          <section className="mb-4">
            <WeekdayPicker
              value={(itemWeekday ?? 7) as IsoWeekday}
              onChange={(weekday) => void saveWeekday(weekday)}
            />
            {weekdaySaving ? (
              <p className="text-xs text-[var(--text-secondary)]">{t("saving")}</p>
            ) : null}
          </section>
        ) : null}

        <section className="mb-4">
          <label className="label">{t("start_date")}</label>
          <div className="flex gap-2 items-center mb-1">
            <input
              className="field flex-1"
              type="date"
              value={startDateDraft}
              onChange={(e) => setStartDateDraft(e.target.value)}
              onBlur={() => {
                const current = getItemStartDate(item) || "";
                if (startDateDraft === current) return;
                void saveStartDate(startDateDraft || null);
              }}
            />
            {startDateDraft ? (
              <button
                type="button"
                className="text-sm text-[var(--accent)] shrink-0"
                disabled={startDateSaving}
                onClick={() => void saveStartDate(null)}
              >
                {t("clear_start_date")}
              </button>
            ) : null}
          </div>
          <p className="text-xs text-[var(--text-secondary)]">{t("start_date_hint")}</p>
          {startDateSaving ? (
            <p className="text-xs text-[var(--text-secondary)]">{t("saving")}</p>
          ) : null}
        </section>

        <div className="flex gap-2 mb-4 overflow-x-auto">
          {RANGE_KEYS.map((r) => (
            <button
              key={r.key}
              className={`chip ${range === r.key ? "chip-on" : ""}`}
              onClick={() => setRange(r.key)}
            >
              {t(r.labelKey)}
            </button>
          ))}
        </div>

        {stats && (
          <div className="stats-grid mb-4">
            <div className="stat-card">
              <div className="stat-label">{t("stat_count")}</div>
              <div className="stat-value">{stats.count}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">{t("stat_coverage")}</div>
              <div className="stat-value">{stats.coverage}%</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">{t("stat_streak")}</div>
              <div className="stat-value">{stats.streak}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">{stats.total != null ? t("stat_total") : t("stat_avg")}</div>
              <div className="stat-value">
                {stats.total != null
                  ? Math.round(stats.total)
                  : stats.average != null
                    ? stats.average.toFixed(1)
                    : "—"}
              </div>
            </div>
          </div>
        )}

        <section className="mb-6">
          <h2 className="section-title">{t("trend")}</h2>
          <div className="chart-card">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={correlated}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="var(--text-tertiary)" />
                <YAxis tick={{ fontSize: 10 }} stroke="var(--text-tertiary)" width={32} />
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  name={item.name}
                  stroke={item.color}
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="mb-6">
          <h2 className="section-title">{t("weather_compare")}</h2>
          <div className="chart-card">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={correlated}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="var(--text-tertiary)" />
                <YAxis tick={{ fontSize: 10 }} stroke="var(--text-tertiary)" width={32} />
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="tempAvg"
                  name={t("temp_avg")}
                  stroke="#FF9F0A"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="humidityAvg"
                  name={t("humidity")}
                  stroke="#64D2FF"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="mb-6">
          <h2 className="section-title">{t("history")}</h2>
          <div className="space-y-2">
            {entries.map((e) => (
              <div key={e.id} className="list-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
                <div className="flex justify-between gap-2 w-full">
                  <span className="font-medium">{e.entryDate}</span>
                  <button
                    className="text-sm text-[var(--accent)]"
                    onClick={() => {
                      setEditId(e.id);
                      setEditNote(e.note || "");
                    }}
                  >
                    {t("edit_note")}
                  </button>
                </div>
                <div className="text-sm text-[var(--text-secondary)] mt-1 break-all">
                  {JSON.stringify(e.valueJson)}
                </div>
                {e.note ? <div className="text-sm mt-1">{e.note}</div> : null}
              </div>
            ))}
            {!entries.length && (
              <p className="text-sm text-[var(--text-secondary)]">{t("no_history")}</p>
            )}
          </div>
        </section>
      </div>

      {editId && (
        <div className="modal-backdrop" onClick={() => setEditId(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-3">{t("edit_note")}</h2>
            <textarea
              className="field min-h-24 mb-3"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
            />
            <button
              className="pill-btn pill-accent w-full justify-center py-3"
              onClick={async () => {
                const entry = entries.find((x) => x.id === editId);
                if (!entry || !item) return;
                await upsertEntry({
                  id: entry.id,
                  itemId: item.id,
                  entryDate: entry.entryDate,
                  valueJson: entry.valueJson,
                  note: editNote,
                });
                setEditId(null);
                const ents = await listEntriesForItem(item.id);
                setEntries(ents);
                await refresh();
              }}
            >
              {t("save")}
            </button>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}