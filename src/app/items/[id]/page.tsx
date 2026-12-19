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
import { FloatingNav } from "@/components/calendar/FloatingNav";
import { useApp } from "@/components/common/AppProvider";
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
import { getItem, listEntriesForItem, upsertEntry } from "@/lib/local/items";
import { listWeatherForDates } from "@/lib/local/weather-cache";
import type { LocalDailyWeather, LocalTrackerEntry, LocalTrackerItem } from "@/lib/types";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "7d", label: "7天" },
  { key: "30d", label: "30天" },
  { key: "90d", label: "90天" },
  { key: "all", label: "全部" },
];

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const { ready, refresh } = useApp();
  const [item, setItem] = useState<LocalTrackerItem | null>(null);
  const [entries, setEntries] = useState<LocalTrackerEntry[]>([]);
  const [weather, setWeather] = useState<LocalDailyWeather[]>([]);
  const [range, setRange] = useState<RangeKey>("30d");
  const [toast, setToast] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editNote, setEditNote] = useState("");

  useEffect(() => {
    if (!ready || !params.id) return;
    void (async () => {
      const it = await getItem(params.id);
      setItem(it || null);
      if (!it) return;
      const ents = await listEntriesForItem(it.id);
      setEntries(ents);
      const dates = ents.map((e) => e.entryDate);
      setWeather(await listWeatherForDates(dates));
    })();
  }, [ready, params.id]);

  const stats = useMemo(
    () => (item ? analyzeItem(item, entries, range) : null),
    [item, entries, range],
  );
  const correlated = useMemo(
    () => (stats ? correlateWithWeather(stats.series, weather) : []),
    [stats, weather],
  );

  if (!ready) return <div className="page-loading">加载中…</div>;
  if (!item) {
    return (
      <div className="page-scroll safe-top px-4">
        <Link href="/items" className="pill-btn">
          ← 返回
        </Link>
        <p className="mt-6 text-[var(--text-secondary)]">未找到该项目</p>
      </div>
    );
  }

  async function exportMd() {
    if (!item || !stats) return;
    const md = buildItemMarkdownReport({ item, entries, weather, range });
    downloadMarkdown(`${item.name}-报告.md`, md);
  }

  async function copyMd() {
    if (!item) return;
    const md = buildItemMarkdownReport({ item, entries, weather, range });
    await copyMarkdown(md);
    setToast("已复制到剪贴板");
    setTimeout(() => setToast(""), 2000);
  }

  return (
    <div className="page-scroll safe-top" style={{ paddingBottom: 120 }}>
      <header className="cal-header">
        <Link href="/items" className="pill-btn">
          ← 项目
        </Link>
        <div className="flex gap-2">
          <button className="pill-btn" onClick={() => void copyMd()}>
            复制.md
          </button>
          <button className="pill-btn pill-accent" onClick={() => void exportMd()}>
            导出.md
          </button>
        </div>
      </header>

      <div className="px-4">
        <h1 className="page-title">
          <span style={{ color: item.color }}>{item.icon}</span> {item.name}
        </h1>
        <p className="page-sub">实时分析 · 历史记录 · 单项目报告</p>

        <div className="flex gap-2 mb-4 overflow-x-auto">
          {RANGES.map((r) => (
            <button
              key={r.key}
              className={`chip ${range === r.key ? "chip-on" : ""}`}
              onClick={() => setRange(r.key)}
            >
              {r.label}
            </button>
          ))}
        </div>

        {stats && (
          <div className="stats-grid mb-4">
            <div className="stat-card">
              <div className="stat-label">记录</div>
              <div className="stat-value">{stats.count}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">覆盖率</div>
              <div className="stat-value">{stats.coverage}%</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">连续</div>
              <div className="stat-value">{stats.streak}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">{stats.total != null ? "累计" : "均值"}</div>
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
          <h2 className="section-title">趋势</h2>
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
          <h2 className="section-title">天气对照</h2>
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
                <Line type="monotone" dataKey="tempAvg" name="均温°C" stroke="#FF9F0A" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="humidityAvg" name="湿度%" stroke="#64D2FF" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="mb-6">
          <h2 className="section-title">历史记录</h2>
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
                    编辑备注
                  </button>
                </div>
                <div className="text-sm text-[var(--text-secondary)] mt-1 break-all">
                  {JSON.stringify(e.valueJson)}
                </div>
                {e.note ? <div className="text-sm mt-1">{e.note}</div> : null}
              </div>
            ))}
            {!entries.length && (
              <p className="text-sm text-[var(--text-secondary)]">暂无记录</p>
            )}
          </div>
        </section>
      </div>

      {editId && (
        <div className="modal-backdrop" onClick={() => setEditId(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-3">编辑备注</h2>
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
              保存
            </button>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
      <FloatingNav />
    </div>
  );
}
