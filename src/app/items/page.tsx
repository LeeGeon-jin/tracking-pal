"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { WeekdayPicker } from "@/components/common/WeekdayPicker";
import { weekdayLabels } from "@/lib/i18n/format";
import { getStarterTemplates } from "@/lib/templates/starters";
import {
  archiveItem,
  enableTemplate,
  isTemplateEnabled,
  listItems,
  upsertItem,
} from "@/lib/local/items";
import { todayStr } from "@/lib/utils/date";
import {
  getItemStartDate,
  getItemWeekday,
  isoWeekdayFromDateStr,
  type IsoWeekday,
  withItemStartDate,
  withItemWeekday,
} from "@/lib/utils/item-schedule";
import type { Cadence, DisplayZone, FieldType, LocalTrackerItem } from "@/lib/types";
import type { MessageKey } from "@/lib/i18n/messages/en";

const FIELD_TYPES: FieldType[] = [
  "time_blocks",
  "number",
  "rating",
  "boolean_check",
  "tags",
  "text",
  "composite",
];

const FIELD_TYPE_KEYS: Record<FieldType, MessageKey> = {
  time_blocks: "field_time_blocks",
  number: "field_number",
  rating: "field_rating",
  boolean_check: "field_boolean_check",
  tags: "field_tags",
  text: "field_text",
  composite: "field_composite",
};

export default function ItemsPage() {
  const { ready, refresh, selectedDate, account } = useApp();
  const { t, locale } = useI18n();
  const [items, setItems] = useState<LocalTrackerItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<LocalTrackerItem | null>(null);
  const weekdays = useMemo(() => weekdayLabels(locale), [locale]);
  const defaultWeekday = isoWeekdayFromDateStr(
    selectedDate || todayStr(account?.timezone),
  );
  const [form, setForm] = useState({
    name: "",
    icon: "📌",
    color: "#0A84FF",
    cadence: "daily" as Cadence,
    displayZone: "all_day" as DisplayZone,
    fieldType: "rating" as FieldType,
    defaultTime: "",
    isRecurring: false,
    weekday: defaultWeekday as IsoWeekday,
    startDate: todayStr(),
  });

  const starters = useMemo(() => getStarterTemplates(locale), [locale]);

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
      weekday: isoWeekdayFromDateStr(selectedDate || todayStr(account?.timezone)),
      startDate: todayStr(),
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
      weekday: getItemWeekday(item) ?? defaultWeekday,
      startDate: getItemStartDate(item) || "",
    });
    setShowForm(true);
  }

  async function save() {
    if (!form.name.trim()) return;
    const baseSchema = editing?.fieldSchema || defaultSchema(form.fieldType, t);
    const withWeekday = withItemWeekday(baseSchema, form.cadence, form.weekday);
    // New custom items default to today; edit may clear startDate with empty string.
    const startDateValue = editing
      ? form.startDate || null
      : form.startDate || todayStr();
    await upsertItem({
      id: editing?.id,
      name: form.name.trim(),
      icon: form.icon,
      color: form.color,
      cadence: form.cadence,
      displayZone: form.displayZone,
      fieldType: form.fieldType,
      fieldSchema: withItemStartDate(withWeekday, startDateValue),
      defaultTime: form.defaultTime || null,
      isRecurring: form.isRecurring,
      isArchived: editing?.isArchived || false,
    });
    setShowForm(false);
    await load();
    await refresh();
  }

  function cadenceLabel(item: LocalTrackerItem) {
    const base =
      item.cadence === "daily"
        ? t("cadence_daily")
        : item.cadence === "weekly"
          ? t("cadence_weekly")
          : t("cadence_monthly");
    if (item.cadence !== "weekly") return base;
    const wd = getItemWeekday(item);
    if (!wd) return base;
    return `${base} · ${weekdays[wd - 1]}`;
  }
  function zoneLabel(z: DisplayZone) {
    return z === "all_day" ? t("zone_all_day") : t("zone_timeline");
  }
  function fieldLabel(f: FieldType) {
    return t(FIELD_TYPE_KEYS[f]);
  }

  return (
    <div className="page-scroll safe-top">
      <header className="cal-header">
        <Link href="/" className="pill-btn" title={t("calendar")}>
          <span className="pill-btn-label">← {t("calendar")}</span>
        </Link>
        <button type="button" className="pill-btn pill-accent" onClick={openCreate}>
          <span className="pill-btn-label">{t("create_new")}</span>
        </button>
      </header>

      <div className="px-4">
        <h1 className="page-title">{t("items_title")}</h1>
        <p className="page-sub">{t("items_sub")}</p>

        <section className="mb-6">
          <h2 className="section-title">{t("my_items")}</h2>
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
                    {cadenceLabel(item)} · {zoneLabel(item.displayZone)} ·{" "}
                    {fieldLabel(item.fieldType)}
                    {item.defaultTime ? ` · ${item.defaultTime}` : ""}
                  </div>
                </Link>
                <div className="flex gap-2 shrink-0">
                  <button className="text-sm text-[var(--accent)]" onClick={() => openEdit(item)}>
                    {t("edit")}
                  </button>
                  <button
                    className="text-sm text-[var(--text-secondary)]"
                    onClick={async () => {
                      await archiveItem(item.id, true);
                      await load();
                      await refresh();
                    }}
                  >
                    {t("archive")}
                  </button>
                </div>
              </div>
            ))}
            {!items.filter((i) => !i.isArchived).length && (
              <p className="text-sm text-[var(--text-secondary)]">{t("no_items")}</p>
            )}
          </div>
        </section>

        <section className="mb-6">
          <h2 className="section-title">{t("templates_title")}</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-3">{t("templates_desc")}</p>
          <div className="space-y-2">
            {starters.map((tpl) => {
              const alreadyOn = isTemplateEnabled(tpl, items);
              return (
                <div key={tpl.id} className="list-card">
                  <div className="flex-1">
                    <div className="font-medium">
                      {tpl.icon} {tpl.name}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-1">{tpl.description}</div>
                  </div>
                  <button
                    type="button"
                    className={`pill-btn shrink-0 ${alreadyOn ? "pill-enabled" : "pill-accent"}`}
                    disabled={alreadyOn}
                    aria-disabled={alreadyOn}
                    onClick={async () => {
                      if (alreadyOn) return;
                      await enableTemplate(tpl);
                      await load();
                      await refresh();
                    }}
                  >
                    {alreadyOn ? t("enabled") : t("enable")}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {items.some((i) => i.isArchived) && (
          <section className="mb-6">
            <h2 className="section-title">{t("archived")}</h2>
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
                    {t("restore")}
                  </button>
                </div>
              ))}
          </section>
        )}
      </div>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <div className="sheet sheet-tall" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-3">
              {editing ? t("edit_item") : t("new_item")}
            </h2>
            <label className="label">{t("name")}</label>
            <input
              className="field mb-2"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label className="label">{t("icon")}</label>
                <input
                  className="field"
                  value={form.icon}
                  onChange={(e) => setForm({ ...form, icon: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t("color")}</label>
                <input
                  className="field"
                  type="color"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                />
              </div>
            </div>
            <label className="label">{t("cadence")}</label>
            <select
              className="field mb-2"
              value={form.cadence}
              onChange={(e) => setForm({ ...form, cadence: e.target.value as Cadence })}
            >
              <option value="daily">{t("cadence_daily")}</option>
              <option value="weekly">{t("cadence_weekly")}</option>
              <option value="monthly">{t("cadence_monthly")}</option>
            </select>
            {form.cadence === "weekly" ? (
              <WeekdayPicker
                value={form.weekday}
                onChange={(weekday) => setForm({ ...form, weekday })}
              />
            ) : null}
            <label className="label">{t("start_date")}</label>
            <div className="flex gap-2 items-center mb-1">
              <input
                className="field flex-1"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
              {editing ? (
                <button
                  type="button"
                  className="text-sm text-[var(--accent)] shrink-0"
                  onClick={() => setForm({ ...form, startDate: "" })}
                >
                  {t("clear_start_date")}
                </button>
              ) : null}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mb-2">{t("start_date_hint")}</p>
            <label className="label">{t("display_zone")}</label>
            <select
              className="field mb-2"
              value={form.displayZone}
              onChange={(e) => setForm({ ...form, displayZone: e.target.value as DisplayZone })}
            >
              <option value="all_day">{t("zone_all_day")}</option>
              <option value="timeline">{t("zone_timeline")}</option>
            </select>
            <label className="label">{t("field_type")}</label>
            <select
              className="field mb-2"
              value={form.fieldType}
              onChange={(e) => setForm({ ...form, fieldType: e.target.value as FieldType })}
            >
              {FIELD_TYPES.map((f) => (
                <option key={f} value={f}>
                  {t(FIELD_TYPE_KEYS[f])}
                </option>
              ))}
            </select>
            <label className="label">{t("default_time")}</label>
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
              {t("show_recurring")}
            </label>
            <button className="pill-btn pill-accent w-full justify-center py-3" onClick={() => void save()}>
              {t("save")}
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

function defaultSchema(
  ft: FieldType,
  tr: (key: MessageKey, vars?: Record<string, string | number>) => string,
): Record<string, unknown> {
  if (ft === "rating") return { max: 5 };
  if (ft === "number") return { unit: "", allowDecimals: true };
  if (ft === "time_blocks") return { allowMultiple: true, qualityMax: 5 };
  if (ft === "composite")
    return {
      fields: [
        { key: "a", label: tr("dim_a"), type: "rating", max: 5 },
        { key: "b", label: tr("dim_b"), type: "rating", max: 5 },
      ],
    };
  return {};
}