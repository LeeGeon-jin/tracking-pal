"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FloatingNav } from "@/components/calendar/FloatingNav";
import { useApp } from "@/components/common/AppProvider";
import { STARTER_TEMPLATES } from "@/lib/templates/starters";
import {
  archiveItem,
  enableTemplate,
  listItems,
  upsertItem,
} from "@/lib/local/items";
import type { Cadence, DisplayZone, FieldType, LocalTrackerItem } from "@/lib/types";

const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value: "time_blocks", label: "时间段" },
  { value: "number", label: "数值" },
  { value: "rating", label: "评分" },
  { value: "boolean_check", label: "勾选打卡" },
  { value: "tags", label: "标签" },
  { value: "text", label: "文本" },
  { value: "composite", label: "复合" },
];

export default function ItemsPage() {
  const { ready, refresh } = useApp();
  const [items, setItems] = useState<LocalTrackerItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<LocalTrackerItem | null>(null);
  const [form, setForm] = useState({
    name: "",
    icon: "📌",
    color: "#0A84FF",
    cadence: "daily" as Cadence,
    displayZone: "all_day" as DisplayZone,
    fieldType: "rating" as FieldType,
    defaultTime: "",
    isRecurring: false,
  });

  async function load() {
    setItems(await listItems(true));
  }

  useEffect(() => {
    if (ready) void load();
  }, [ready]);

  function openCreate() {
    setEditing(null);
    setForm({
      name: "",
      icon: "📌",
      color: "#0A84FF",
      cadence: "daily",
      displayZone: "all_day",
      fieldType: "rating",
      defaultTime: "",
      isRecurring: false,
    });
    setShowForm(true);
  }

  function openEdit(item: LocalTrackerItem) {
    setEditing(item);
    setForm({
      name: item.name,
      icon: item.icon,
      color: item.color,
      cadence: item.cadence,
      displayZone: item.displayZone,
      fieldType: item.fieldType,
      defaultTime: item.defaultTime || "",
      isRecurring: item.isRecurring,
    });
    setShowForm(true);
  }

  async function save() {
    if (!form.name.trim()) return;
    await upsertItem({
      id: editing?.id,
      name: form.name.trim(),
      icon: form.icon,
      color: form.color,
      cadence: form.cadence,
      displayZone: form.displayZone,
      fieldType: form.fieldType,
      fieldSchema: editing?.fieldSchema || defaultSchema(form.fieldType),
      defaultTime: form.defaultTime || null,
      isRecurring: form.isRecurring,
      isArchived: editing?.isArchived || false,
    });
    setShowForm(false);
    await load();
    await refresh();
  }

  return (
    <div className="page-scroll safe-top" style={{ paddingBottom: 120 }}>
      <header className="cal-header">
        <Link href="/" className="pill-btn">
          ← 日历
        </Link>
        <button className="pill-btn pill-accent" onClick={openCreate}>
          + 新建
        </button>
      </header>

      <div className="px-4">
        <h1 className="page-title">项目 Items</h1>
        <p className="page-sub">管理全部自定义追踪项与可选示例模板</p>

        <section className="mb-6">
          <h2 className="section-title">我的项目</h2>
          <div className="space-y-2">
            {items.filter((i) => !i.isArchived).map((item) => (
              <div key={item.id} className="list-card">
                <Link href={`/items/${item.id}`} className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: item.color }}
                    />
                    <span className="font-medium truncate">
                      {item.icon} {item.name}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1">
                    {cadenceLabel(item.cadence)} · {zoneLabel(item.displayZone)} ·{" "}
                    {fieldLabel(item.fieldType)}
                    {item.defaultTime ? ` · ${item.defaultTime}` : ""}
                  </div>
                </Link>
                <div className="flex gap-2 shrink-0">
                  <button className="text-sm text-[var(--accent)]" onClick={() => openEdit(item)}>
                    编辑
                  </button>
                  <button
                    className="text-sm text-[var(--text-secondary)]"
                    onClick={async () => {
                      await archiveItem(item.id, true);
                      await load();
                      await refresh();
                    }}
                  >
                    归档
                  </button>
                </div>
              </div>
            ))}
            {!items.filter((i) => !i.isArchived).length && (
              <p className="text-sm text-[var(--text-secondary)]">暂无项目，可启用下方模板。</p>
            )}
          </div>
        </section>

        <section className="mb-6">
          <h2 className="section-title">可选示例模板</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-3">
            仅供参考，可启用后自由修改，也可完全忽略。
          </p>
          <div className="space-y-2">
            {STARTER_TEMPLATES.map((t) => (
              <div key={t.id} className="list-card">
                <div className="flex-1">
                  <div className="font-medium">
                    {t.icon} {t.name}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1">{t.description}</div>
                </div>
                <button
                  className="pill-btn pill-accent shrink-0"
                  onClick={async () => {
                    await enableTemplate(t);
                    await load();
                    await refresh();
                  }}
                >
                  启用
                </button>
              </div>
            ))}
          </div>
        </section>

        {items.some((i) => i.isArchived) && (
          <section className="mb-6">
            <h2 className="section-title">已归档</h2>
            {items
              .filter((i) => i.isArchived)
              .map((item) => (
                <div key={item.id} className="list-card opacity-70">
                  <span>
                    {item.icon} {item.name}
                  </span>
                  <button
                    className="text-sm text-[var(--accent)]"
                    onClick={async () => {
                      await archiveItem(item.id, false);
                      await load();
                      await refresh();
                    }}
                  >
                    恢复
                  </button>
                </div>
              ))}
          </section>
        )}
      </div>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <div className="sheet sheet-tall" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-3">{editing ? "编辑项目" : "新建项目"}</h2>
            <label className="label">名称</label>
            <input
              className="field mb-2"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label className="label">图标</label>
                <input
                  className="field"
                  value={form.icon}
                  onChange={(e) => setForm({ ...form, icon: e.target.value })}
                />
              </div>
              <div>
                <label className="label">颜色</label>
                <input
                  className="field"
                  type="color"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                />
              </div>
            </div>
            <label className="label">周期</label>
            <select
              className="field mb-2"
              value={form.cadence}
              onChange={(e) => setForm({ ...form, cadence: e.target.value as Cadence })}
            >
              <option value="daily">每日</option>
              <option value="weekly">每周</option>
              <option value="monthly">每月</option>
            </select>
            <label className="label">展示位置</label>
            <select
              className="field mb-2"
              value={form.displayZone}
              onChange={(e) => setForm({ ...form, displayZone: e.target.value as DisplayZone })}
            >
              <option value="all_day">全天区</option>
              <option value="timeline">时间轴</option>
            </select>
            <label className="label">字段类型</label>
            <select
              className="field mb-2"
              value={form.fieldType}
              onChange={(e) => setForm({ ...form, fieldType: e.target.value as FieldType })}
            >
              {FIELD_TYPES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
            <label className="label">默认时间（可选）</label>
            <input
              className="field mb-2"
              type="time"
              value={form.defaultTime}
              onChange={(e) => setForm({ ...form, defaultTime: e.target.value })}
            />
            <label className="flex items-center gap-2 mb-4 text-sm">
              <input
                type="checkbox"
                checked={form.isRecurring}
                onChange={(e) => setForm({ ...form, isRecurring: e.target.checked })}
              />
              显示重复图标
            </label>
            <button className="pill-btn pill-accent w-full justify-center py-3" onClick={() => void save()}>
              保存
            </button>
          </div>
        </div>
      )}

      <FloatingNav />
    </div>
  );
}

function cadenceLabel(c: Cadence) {
  return c === "daily" ? "每日" : c === "weekly" ? "每周" : "每月";
}
function zoneLabel(z: DisplayZone) {
  return z === "all_day" ? "全天区" : "时间轴";
}
function fieldLabel(f: FieldType) {
  return FIELD_TYPES.find((x) => x.value === f)?.label || f;
}
function defaultSchema(t: FieldType): Record<string, unknown> {
  if (t === "rating") return { max: 5 };
  if (t === "number") return { unit: "", allowDecimals: true };
  if (t === "time_blocks") return { allowMultiple: true, qualityMax: 5 };
  if (t === "composite")
    return {
      fields: [
        { key: "a", label: "维度A", type: "rating", max: 5 },
        { key: "b", label: "维度B", type: "rating", max: 5 },
      ],
    };
  return {};
}
