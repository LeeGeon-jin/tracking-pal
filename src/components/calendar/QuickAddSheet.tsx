"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import {
  enableTemplate,
  isTemplateEnabled,
  upsertEntry,
  upsertItem,
} from "@/lib/local/items";
import { getStarterTemplates } from "@/lib/templates/starters";
import { WeekdayPicker } from "@/components/common/WeekdayPicker";
import { minutesBetween } from "@/lib/utils/date";
import {
  isoWeekdayFromDateStr,
  isItemShownOnDate,
  type IsoWeekday,
  withItemStartDate,
  withItemWeekday,
} from "@/lib/utils/item-schedule";
import { todayStr } from "@/lib/utils/date";
import { useSpeech } from "@/hooks/useSpeech";
import type { Cadence, DisplayZone, FieldType, LocalTrackerItem } from "@/lib/types";
import type { StarterTemplate } from "@/lib/templates/starters";
import type { MessageKey } from "@/lib/i18n/messages/en";

type SheetMode = "entry" | "item";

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

const ICON_PRESETS = ["📌", "⭐", "💪", "😴", "🤧", "🧠", "💰", "🏃", "📚", "☕"];
const COLOR_PRESETS = ["#0A84FF", "#5E5CE6", "#FF9F0A", "#30D158", "#FF453A", "#64D2FF", "#BF5AF2"];

function emptyItemForm(weekday: IsoWeekday, startDate = todayStr()) {
  return {
    name: "",
    icon: "📌",
    color: "#0A84FF",
    cadence: "daily" as Cadence,
    displayZone: "all_day" as DisplayZone,
    fieldType: "rating" as FieldType,
    defaultTime: "",
    weekday,
    startDate,
  };
}

export function QuickAddSheet({
  open,
  onClose,
  initialItemId = null,
}: {
  open: boolean;
  onClose: () => void;
  /** When set, open in entry mode pre-selected to this item. */
  initialItemId?: string | null;
}) {
  const { items, selectedDate, refresh, entries } = useApp();
  const { t, locale } = useI18n();
  const defaultWeekday = isoWeekdayFromDateStr(selectedDate);
  const allActiveItems = useMemo(() => items.filter((i) => !i.isArchived), [items]);
  /** Entry tab: only items scheduled for the selected calendar date. */
  const entryItems = useMemo(
    () =>
      allActiveItems.filter((i) => {
        const hasEntry = entries.some((e) => e.itemId === i.id);
        return isItemShownOnDate(i, selectedDate, { hasEntry });
      }),
    [allActiveItems, selectedDate, entries],
  );
  const starters = useMemo(() => getStarterTemplates(locale), [locale]);
  const availableStarters = useMemo(
    () => starters.filter((tpl) => !isTemplateEnabled(tpl, allActiveItems)),
    [starters, allActiveItems],
  );
  const [mode, setMode] = useState<SheetMode>("entry");
  const [itemId, setItemId] = useState("");
  const item = useMemo(
    () => entryItems.find((i) => i.id === itemId) || entryItems[0],
    [entryItems, itemId],
  );
  const existing = entries.find((e) => e.itemId === item?.id);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [enablingId, setEnablingId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState(() => emptyItemForm(defaultWeekday));
  const openedAtRef = useRef(0);

  // field states
  const [score, setScore] = useState(3);
  const [numberValue, setNumberValue] = useState("");
  const [checked, setChecked] = useState(false);
  const [checkTime, setCheckTime] = useState("21:00");
  const [textValue, setTextValue] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [blocks, setBlocks] = useState([{ start: "23:00", end: "07:00" }]);
  const [quality, setQuality] = useState(4);
  const [composite, setComposite] = useState<Record<string, number>>({});

  const speech = useSpeech((text, isFinal) => {
    if (isFinal) setNote((prev) => (prev ? `${prev}${text}` : text));
  });

  useEffect(() => {
    if (!open) return;
    openedAtRef.current = Date.now();
    setMode(allActiveItems.length ? "entry" : "item");
    setItemForm(emptyItemForm(isoWeekdayFromDateStr(selectedDate)));
    const preferred =
      (initialItemId &&
        entryItems.find((i) => i.id === initialItemId)?.id) ||
      entryItems[0]?.id ||
      "";
    setItemId(preferred);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only reset when sheet opens
  }, [open]);

  // Keep entry selection aligned when the calendar date (and thus weekday filter) changes.
  useEffect(() => {
    if (!open || mode !== "entry") return;
    if (itemId && entryItems.some((i) => i.id === itemId)) return;
    setItemId(entryItems[0]?.id || "");
  }, [open, mode, selectedDate, entryItems, itemId]);

  useEffect(() => {
    if (!open || !item || mode !== "entry") return;
    setItemId(item.id);
    setNote(existing?.note || "");
    const v = existing?.valueJson || {};
    setScore(Number(v.score ?? 3));
    setNumberValue(v.value != null ? String(v.value) : "");
    setChecked(Boolean(v.checked));
    setCheckTime(String(v.time || item.defaultTime || "21:00"));
    setTextValue(String(v.text || ""));
    setTags((v.tags as string[]) || []);
    setBlocks(
      (v.blocks as { start: string; end: string }[]) || [
        { start: "23:00", end: "07:00" },
      ],
    );
    setQuality(Number(v.quality ?? 4));
    const fields = (item.fieldSchema.fields as { key: string }[]) || [];
    const comp: Record<string, number> = {};
    for (const f of fields) comp[f.key] = Number(v[f.key] ?? 3);
    setComposite(comp);
  }, [open, item, existing, mode]);

  if (!open) return null;

  function requestClose() {
    if (Date.now() - openedAtRef.current < 350) return;
    onClose();
  }

  async function saveEntry(inputMethod: "text" | "voice" = "text") {
    if (!item) return;
    setSaving(true);
    try {
      const valueJson = buildValue(item);
      await upsertEntry({
        id: existing?.id,
        itemId: item.id,
        entryDate: selectedDate,
        valueJson,
        note: note || null,
        inputMethod,
      });
      await refresh();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function enableStarter(template: StarterTemplate) {
    setEnablingId(template.id);
    try {
      const created = await enableTemplate(template);
      await refresh();
      setItemId(created.id);
      setMode("entry");
    } finally {
      setEnablingId(null);
    }
  }

  async function saveNewItem() {
    if (!itemForm.name.trim()) return;
    setSaving(true);
    try {
      const created = await upsertItem({
        name: itemForm.name.trim(),
        icon: itemForm.icon || "📌",
        color: itemForm.color,
        cadence: itemForm.cadence,
        displayZone: itemForm.displayZone,
        fieldType: itemForm.fieldType,
        fieldSchema: withItemStartDate(
          withItemWeekday(
            defaultSchema(itemForm.fieldType, t),
            itemForm.cadence,
            itemForm.weekday,
          ),
          itemForm.startDate || todayStr(),
        ),
        defaultTime: itemForm.defaultTime || null,
        isRecurring: false,
      });
      await refresh();
      setItemId(created.id);
      setItemForm(emptyItemForm(isoWeekdayFromDateStr(selectedDate), todayStr()));
      setMode("entry");
    } finally {
      setSaving(false);
    }
  }

  function buildValue(target: LocalTrackerItem): Record<string, unknown> {
    switch (target.fieldType) {
      case "time_blocks": {
        const totalMinutes = blocks.reduce(
          (s, b) => s + minutesBetween(b.start, b.end),
          0,
        );
        return { blocks, totalMinutes, quality };
      }
      case "number":
        return {
          value: Number(numberValue) || 0,
          unit: target.fieldSchema.unit || "",
          tags,
        };
      case "rating":
        return {
          score,
          max: target.fieldSchema.max || 5,
          tags,
        };
      case "boolean_check":
        return { checked, time: checkTime };
      case "tags":
        return { tags };
      case "text":
        return { text: textValue };
      case "composite":
        return { ...composite };
      default:
        return {};
    }
  }

  const presetTags = (item?.fieldSchema.presetTags as string[]) || [];
  const showModeToggle = allActiveItems.length > 0;

  return (
    <div className="modal-backdrop" role="presentation" onClick={requestClose}>
      <div
        className="sheet sheet-tall"
        role="dialog"
        aria-modal="true"
        aria-label={t("quick_add")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 mb-3 min-w-0">
          <h2 className="text-lg font-semibold min-w-0 truncate">{t("quick_add")}</h2>
          <button
            type="button"
            className="text-[var(--accent)] shrink-0"
            onClick={onClose}
          >
            {t("close")}
          </button>
        </div>

        {showModeToggle && (
          <div className="segmented mb-3" role="tablist" aria-label={t("quick_add")}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "entry"}
              className={mode === "entry" ? "segmented-on" : undefined}
              onClick={() => setMode("entry")}
            >
              {t("mode_add_entry")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "item"}
              className={mode === "item" ? "segmented-on" : undefined}
              onClick={() => setMode("item")}
            >
              {t("new_item")}
            </button>
          </div>
        )}

        {mode === "item" ? (
          <div className="space-y-3">
            {availableStarters.length > 0 ? (
              <>
                <p className="text-sm text-[var(--text-secondary)]">{t("no_items_hint")}</p>
                <div>
                  <p className="label mb-2">{t("templates_title")}</p>
                  <ul className="space-y-2">
                    {availableStarters.map((tpl) => (
                      <li key={tpl.id}>
                        <button
                          type="button"
                          className="w-full text-left pill-row flex items-center gap-2"
                          disabled={enablingId === tpl.id}
                          onClick={() => void enableStarter(tpl)}
                        >
                          <span className="text-xl leading-none">{tpl.icon}</span>
                          <span className="flex-1 min-w-0">
                            <span className="block font-medium truncate">{tpl.name}</span>
                            <span className="block text-xs text-[var(--text-secondary)] truncate">
                              {tpl.description}
                            </span>
                          </span>
                          <span className="text-[var(--accent)] text-sm shrink-0">
                            {enablingId === tpl.id ? "…" : t("enable")}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : null}

            <div className={availableStarters.length > 0 ? "pt-1 border-t border-[var(--border)]" : undefined}>
              <p className={`label mb-2 ${availableStarters.length > 0 ? "mt-2" : ""}`}>
                {t("create_custom_item")}
              </p>
              <label className="label">{t("name")}</label>
              <input
                className="field mb-2"
                value={itemForm.name}
                placeholder={t("name")}
                onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
              />

              <label className="label">{t("icon")}</label>
              <div className="flex flex-wrap gap-2 mb-2">
                {ICON_PRESETS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    className={`chip ${itemForm.icon === icon ? "chip-on" : ""}`}
                    onClick={() => setItemForm({ ...itemForm, icon })}
                  >
                    {icon}
                  </button>
                ))}
              </div>
              <input
                className="field mb-2"
                value={itemForm.icon}
                onChange={(e) => setItemForm({ ...itemForm, icon: e.target.value })}
              />

              <label className="label">{t("color")}</label>
              <div className="flex flex-wrap gap-2 mb-2 items-center">
                {COLOR_PRESETS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={color}
                    className={`color-swatch ${itemForm.color === color ? "color-swatch-on" : ""}`}
                    style={{ background: color }}
                    onClick={() => setItemForm({ ...itemForm, color })}
                  />
                ))}
                <input
                  className="field w-14 p-1 h-9"
                  type="color"
                  value={itemForm.color}
                  onChange={(e) => setItemForm({ ...itemForm, color: e.target.value })}
                />
              </div>

              <label className="label">{t("cadence")}</label>
              <select
                className="field mb-2"
                value={itemForm.cadence}
                onChange={(e) =>
                  setItemForm({ ...itemForm, cadence: e.target.value as Cadence })
                }
              >
                <option value="daily">{t("cadence_daily")}</option>
                <option value="weekly">{t("cadence_weekly")}</option>
                <option value="monthly">{t("cadence_monthly")}</option>
              </select>

              {itemForm.cadence === "weekly" ? (
                <WeekdayPicker
                  value={itemForm.weekday}
                  onChange={(weekday) => setItemForm({ ...itemForm, weekday })}
                />
              ) : null}

              <label className="label">{t("start_date")}</label>
              <input
                className="field mb-1"
                type="date"
                value={itemForm.startDate}
                onChange={(e) => setItemForm({ ...itemForm, startDate: e.target.value })}
              />
              <p className="text-xs text-[var(--text-secondary)] mb-2">{t("start_date_hint")}</p>

              <label className="label">{t("display_zone")}</label>
              <select
                className="field mb-2"
                value={itemForm.displayZone}
                onChange={(e) =>
                  setItemForm({ ...itemForm, displayZone: e.target.value as DisplayZone })
                }
              >
                <option value="all_day">{t("zone_all_day")}</option>
                <option value="timeline">{t("zone_timeline")}</option>
              </select>

              <label className="label">{t("field_type")}</label>
              <select
                className="field mb-3"
                value={itemForm.fieldType}
                onChange={(e) =>
                  setItemForm({ ...itemForm, fieldType: e.target.value as FieldType })
                }
              >
                {FIELD_TYPES.map((f) => (
                  <option key={f} value={f}>
                    {t(FIELD_TYPE_KEYS[f])}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="pill-btn pill-accent w-full justify-center py-3"
                disabled={saving || !itemForm.name.trim()}
                onClick={() => void saveNewItem()}
              >
                {saving ? t("saving") : t("save")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <label className="label">{t("project")}</label>
            {entryItems.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] mb-3">
                {t("no_items_for_weekday")}
              </p>
            ) : (
              <select
                className="field mb-3"
                value={item?.id || ""}
                onChange={(e) => setItemId(e.target.value)}
              >
                {entryItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.icon} {i.name}
                  </option>
                ))}
              </select>
            )}

            {item?.fieldType === "rating" && (
              <div className="mb-3">
                <label className="label">{t("score", { n: score })}</label>
                <input
                  type="range"
                  min={1}
                  max={Number(item.fieldSchema.max || 5)}
                  value={score}
                  onChange={(e) => setScore(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            )}

            {item?.fieldType === "number" && (
              <div className="mb-3">
                <label className="label">
                  {t("number_label")}
                  {item.fieldSchema.unit ? ` (${String(item.fieldSchema.unit)})` : ""}
                </label>
                <input
                  className="field"
                  type="number"
                  value={numberValue}
                  onChange={(e) => setNumberValue(e.target.value)}
                />
              </div>
            )}

            {item?.fieldType === "boolean_check" && (
              <div className="mb-3 flex flex-wrap items-center gap-3 min-w-0">
                <label className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setChecked(e.target.checked)}
                  />
                  {t("completed")}
                </label>
                <input
                  className="field time-block-input max-w-[9rem]"
                  type="time"
                  value={checkTime}
                  onChange={(e) => setCheckTime(e.target.value)}
                />
              </div>
            )}

            {item?.fieldType === "text" && (
              <div className="mb-3">
                <label className="label">{t("content")}</label>
                <textarea
                  className="field min-h-20"
                  value={textValue}
                  onChange={(e) => setTextValue(e.target.value)}
                />
              </div>
            )}

            {item?.fieldType === "time_blocks" && (
              <div className="mb-3 space-y-2 min-w-0">
                <label className="label">{t("time_blocks")}</label>
                {blocks.map((b, i) => (
                  <div key={i} className="time-block-row">
                    <input
                      className="field time-block-input"
                      type="time"
                      value={b.start}
                      onChange={(e) => {
                        const next = [...blocks];
                        next[i] = { ...next[i], start: e.target.value };
                        setBlocks(next);
                      }}
                    />
                    <span className="time-block-arrow" aria-hidden="true">
                      →
                    </span>
                    <input
                      className="field time-block-input"
                      type="time"
                      value={b.end}
                      onChange={(e) => {
                        const next = [...blocks];
                        next[i] = { ...next[i], end: e.target.value };
                        setBlocks(next);
                      }}
                    />
                    {blocks.length > 1 && (
                      <button
                        type="button"
                        className="time-block-remove"
                        onClick={() => setBlocks(blocks.filter((_, j) => j !== i))}
                      >
                        {t("delete")}
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="text-sm text-[var(--accent)]"
                  onClick={() => setBlocks([...blocks, { start: "13:00", end: "14:00" }])}
                >
                  {t("add_block")}
                </button>
                <label className="label mt-2">{t("quality", { n: quality })}</label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full min-w-0"
                />
              </div>
            )}

            {item?.fieldType === "composite" && (
              <div className="mb-3 space-y-2">
                {((item.fieldSchema.fields as { key: string; label: string; max?: number }[]) || []).map(
                  (f) => (
                    <div key={f.key}>
                      <label className="label">
                        {f.label} {composite[f.key] ?? 3}
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={f.max || 5}
                        value={composite[f.key] ?? 3}
                        onChange={(e) =>
                          setComposite({ ...composite, [f.key]: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </div>
                  ),
                )}
              </div>
            )}

            {(item?.fieldType === "tags" ||
              item?.fieldType === "rating" ||
              item?.fieldType === "number") &&
              presetTags.length > 0 && (
                <div className="mb-3">
                  <label className="label">{t("tags")}</label>
                  <div className="flex flex-wrap gap-2">
                    {presetTags.map((tag) => {
                      const on = tags.includes(tag);
                      return (
                        <button
                          type="button"
                          key={tag}
                          className={`chip ${on ? "chip-on" : ""}`}
                          onClick={() =>
                            setTags(on ? tags.filter((x) => x !== tag) : [...tags, tag])
                          }
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            <label className="label">{t("note")}</label>
            <textarea
              className="field min-h-24 mb-2"
              placeholder={t("note_placeholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="flex items-center gap-2 mb-4">
              <button
                type="button"
                className={`pill-btn ${speech.listening ? "pill-accent" : ""}`}
                onClick={() => {
                  if (speech.listening) speech.stop();
                  else {
                    const ok = speech.start();
                    if (!ok) speech.setFallbackHint(true);
                  }
                }}
              >
                {speech.listening ? t("voice_stop") : t("voice_start")}
              </button>
              {speech.fallbackHint && (
                <span className="text-xs text-[var(--text-secondary)]">{t("voice_fallback")}</span>
              )}
            </div>

            <button
              type="button"
              className="pill-btn pill-accent w-full justify-center py-3"
              disabled={saving || !item || entryItems.length === 0}
              onClick={() => void saveEntry(speech.listening ? "voice" : "text")}
            >
              {saving ? t("saving") : t("save_entry")}
            </button>
          </>
        )}
      </div>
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
