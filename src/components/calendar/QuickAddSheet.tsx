"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { enableTemplate, upsertEntry } from "@/lib/local/items";
import { getStarterTemplates } from "@/lib/templates/starters";
import { minutesBetween } from "@/lib/utils/date";
import { useSpeech } from "@/hooks/useSpeech";
import type { LocalTrackerItem } from "@/lib/types";
import type { StarterTemplate } from "@/lib/templates/starters";

export function QuickAddSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { items, selectedDate, refresh, entries } = useApp();
  const { t, locale } = useI18n();
  const activeItems = items.filter((i) => !i.isArchived);
  const starters = useMemo(() => getStarterTemplates(locale).slice(0, 4), [locale]);
  const [itemId, setItemId] = useState(activeItems[0]?.id || "");
  const item = useMemo(
    () => activeItems.find((i) => i.id === itemId) || activeItems[0],
    [activeItems, itemId],
  );
  const existing = entries.find((e) => e.itemId === item?.id);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [enablingId, setEnablingId] = useState<string | null>(null);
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
  }, [open]);

  useEffect(() => {
    if (!open || !item) return;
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
  }, [open, item, existing]);

  if (!open) return null;

  function requestClose() {
    // Ignore backdrop dismiss for a short window after open so iOS Safari
    // ghost clicks / the same tap that opened the sheet don't instantly close it.
    if (Date.now() - openedAtRef.current < 350) return;
    onClose();
  }

  async function save(inputMethod: "text" | "voice" = "text") {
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
    } finally {
      setEnablingId(null);
    }
  }

  function buildValue(item: LocalTrackerItem): Record<string, unknown> {
    switch (item.fieldType) {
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
          unit: item.fieldSchema.unit || "",
          tags,
        };
      case "rating":
        return {
          score,
          max: item.fieldSchema.max || 5,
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

  return (
    <div className="modal-backdrop" role="presentation" onClick={requestClose}>
      <div
        className="sheet sheet-tall"
        role="dialog"
        aria-modal="true"
        aria-label={t("quick_add")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">{t("quick_add")}</h2>
          <button type="button" className="text-[var(--accent)]" onClick={onClose}>
            {t("close")}
          </button>
        </div>

        {!activeItems.length ? (
          <div className="space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">{t("no_items_hint")}</p>
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              {t("templates_title")}
            </p>
            <ul className="space-y-2">
              {starters.map((tpl) => (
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
            <Link
              href="/items"
              className="pill-btn pill-accent w-full justify-center py-3"
              onClick={onClose}
            >
              {t("items")}
            </Link>
          </div>
        ) : (
          <>
            <label className="label">{t("project")}</label>
            <select
              className="field mb-3"
              value={item?.id}
              onChange={(e) => setItemId(e.target.value)}
            >
              {activeItems.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.icon} {i.name}
                </option>
              ))}
            </select>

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
              <div className="mb-3 flex items-center gap-3">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setChecked(e.target.checked)}
                  />
                  {t("completed")}
                </label>
                <input
                  className="field w-28"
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
              <div className="mb-3 space-y-2">
                <label className="label">{t("time_blocks")}</label>
                {blocks.map((b, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <input
                      className="field"
                      type="time"
                      value={b.start}
                      onChange={(e) => {
                        const next = [...blocks];
                        next[i] = { ...next[i], start: e.target.value };
                        setBlocks(next);
                      }}
                    />
                    <span>→</span>
                    <input
                      className="field"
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
                        className="text-[var(--danger)]"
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
                  className="w-full"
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
              disabled={saving || !item}
              onClick={() => void save(speech.listening ? "voice" : "text")}
            >
              {saving ? t("saving") : t("save_entry")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
