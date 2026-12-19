"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/common/AppProvider";
import { upsertEntry } from "@/lib/local/items";
import { minutesBetween } from "@/lib/utils/date";
import { useSpeech } from "@/hooks/useSpeech";
import type { LocalTrackerItem } from "@/lib/types";

export function QuickAddSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { items, selectedDate, refresh, entries } = useApp();
  const activeItems = items.filter((i) => !i.isArchived);
  const [itemId, setItemId] = useState(activeItems[0]?.id || "");
  const item = useMemo(
    () => activeItems.find((i) => i.id === itemId) || activeItems[0],
    [activeItems, itemId],
  );
  const existing = entries.find((e) => e.itemId === item?.id);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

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

  const speech = useSpeech((t, isFinal) => {
    if (isFinal) setNote((prev) => (prev ? `${prev}${t}` : t));
    else {
      /* interim ignored for simplicity in note append mode */
    }
  });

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
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet sheet-tall" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">快速录入</h2>
          <button className="text-[var(--accent)]" onClick={onClose}>
            关闭
          </button>
        </div>

        {!activeItems.length ? (
          <p className="text-sm text-[var(--text-secondary)]">
            还没有追踪项目。请先到「项目」页启用模板或新建。
          </p>
        ) : (
          <>
            <label className="label">项目</label>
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
                <label className="label">评分 {score}</label>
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
                  数值 {item.fieldSchema.unit ? `(${String(item.fieldSchema.unit)})` : ""}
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
                  已完成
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
                <label className="label">内容</label>
                <textarea
                  className="field min-h-20"
                  value={textValue}
                  onChange={(e) => setTextValue(e.target.value)}
                />
              </div>
            )}

            {item?.fieldType === "time_blocks" && (
              <div className="mb-3 space-y-2">
                <label className="label">时间段</label>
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
                        className="text-[var(--danger)]"
                        onClick={() => setBlocks(blocks.filter((_, j) => j !== i))}
                      >
                        删
                      </button>
                    )}
                  </div>
                ))}
                <button
                  className="text-sm text-[var(--accent)]"
                  onClick={() => setBlocks([...blocks, { start: "13:00", end: "14:00" }])}
                >
                  + 添加时段
                </button>
                <label className="label mt-2">质量 {quality}</label>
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
                  <label className="label">标签</label>
                  <div className="flex flex-wrap gap-2">
                    {presetTags.map((t) => {
                      const on = tags.includes(t);
                      return (
                        <button
                          key={t}
                          className={`chip ${on ? "chip-on" : ""}`}
                          onClick={() =>
                            setTags(on ? tags.filter((x) => x !== t) : [...tags, t])
                          }
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            <label className="label">备注</label>
            <textarea
              className="field min-h-24 mb-2"
              placeholder="打字或语音录入…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="flex items-center gap-2 mb-4">
              <button
                className={`pill-btn ${speech.listening ? "pill-accent" : ""}`}
                onClick={() => {
                  if (speech.listening) speech.stop();
                  else {
                    const ok = speech.start();
                    if (!ok) speech.setFallbackHint(true);
                  }
                }}
              >
                {speech.listening ? "停止语音" : "🎤 语音录入"}
              </button>
              {speech.fallbackHint && (
                <span className="text-xs text-[var(--text-secondary)]">
                  当前浏览器不支持语音识别，请使用系统输入法麦克风听写。
                </span>
              )}
            </div>

            <button
              className="pill-btn pill-accent w-full justify-center py-3"
              disabled={saving || !item}
              onClick={() => void save(speech.listening ? "voice" : "text")}
            >
              {saving ? "保存中…" : "保存记录"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
