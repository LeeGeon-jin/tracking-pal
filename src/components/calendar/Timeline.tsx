"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { isToday, nowTimeStr, timeToMinutes } from "@/lib/utils/date";
import { isItemShownOnDate } from "@/lib/utils/item-schedule";
import { toggleBooleanCheck } from "@/lib/local/items";
import type { LocalTrackerEntry, LocalTrackerItem } from "@/lib/types";

const HOUR_HEIGHT = 56;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function Timeline({
  onSelectItem,
}: {
  onSelectItem?: (item: LocalTrackerItem) => void;
}) {
  const { selectedDate, items, entries, account, refresh } = useApp();
  const { t } = useI18n();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(nowTimeStr(account?.timezone));

  useEffect(() => {
    const id = setInterval(() => setNow(nowTimeStr(account?.timezone)), 30000);
    return () => clearInterval(id);
  }, [account?.timezone]);

  useEffect(() => {
    if (!scrollRef.current) return;
    const minutes = isToday(selectedDate) ? timeToMinutes(now) : 8 * 60;
    scrollRef.current.scrollTop = Math.max(0, (minutes / 60) * HOUR_HEIGHT - 120);
  }, [selectedDate, now]);

  const timelineItems = items.filter((i) => {
    if (i.displayZone !== "timeline") return false;
    const hasEntry = entries.some((e) => e.itemId === i.id);
    return isItemShownOnDate(i, selectedDate, { hasEntry });
  });

  const blocks = useMemo(() => {
    const result: Array<{
      item: LocalTrackerItem;
      entry: LocalTrackerEntry;
      start: number;
      end: number;
      label: string;
    }> = [];
    for (const item of timelineItems) {
      const entry = entries.find((e) => e.itemId === item.id);
      if (!entry) {
        if (item.fieldType === "boolean_check" && item.defaultTime) {
          const start = timeToMinutes(item.defaultTime);
          result.push({
            item,
            entry: {
              id: `virtual-${item.id}`,
              accountId: "",
              itemId: item.id,
              entryDate: selectedDate,
              valueJson: { checked: false, time: item.defaultTime },
              note: null,
              inputMethod: "text",
              deletedAt: null,
              createdAt: "",
              updatedAt: "",
            },
            start,
            end: start + 30,
            label: item.name,
          });
        }
        continue;
      }
      if (item.fieldType === "time_blocks") {
        const segs = (entry.valueJson.blocks as { start: string; end: string }[]) || [];
        for (const seg of segs) {
          const start = timeToMinutes(seg.start);
          let end = timeToMinutes(seg.end);
          if (end <= start) end += 24 * 60;
          result.push({
            item,
            entry,
            start: start % (24 * 60),
            end: Math.min(end, 24 * 60),
            label: item.name,
          });
        }
      } else if (item.fieldType === "boolean_check") {
        const t = String(entry.valueJson.time || item.defaultTime || "09:00");
        const start = timeToMinutes(t);
        result.push({
          item,
          entry,
          start,
          end: start + 30,
          label: item.name,
        });
      }
    }
    return result;
  }, [timelineItems, entries, selectedDate]);

  async function onToggle(item: LocalTrackerItem) {
    await toggleBooleanCheck(item, selectedDate);
    await refresh();
  }

  const showNow = isToday(selectedDate);
  const nowMinutes = timeToMinutes(now);

  return (
    <div className="timeline" ref={scrollRef}>
      <div className="timeline-inner" style={{ height: 24 * HOUR_HEIGHT }}>
        {HOURS.map((h) => (
          <div key={h} className="timeline-hour" style={{ top: h * HOUR_HEIGHT, height: HOUR_HEIGHT }}>
            <span className="timeline-label">
              {String(h).padStart(2, "0")}:00
            </span>
            <div className="timeline-line" />
          </div>
        ))}

        {blocks.map((b, idx) => {
          const top = (b.start / 60) * HOUR_HEIGHT;
          const height = Math.max(28, ((b.end - b.start) / 60) * HOUR_HEIGHT - 4);
          const checked = Boolean(b.entry.valueJson.checked);
          const isCheck = b.item.fieldType === "boolean_check";
          return (
            <div
              key={`${b.item.id}-${idx}-${b.start}`}
              role="button"
              tabIndex={0}
              className="time-block time-block-tap"
              style={{
                top,
                height,
                background: isCheck
                  ? "var(--block-bg)"
                  : `${b.item.color}33`,
                borderColor: `${b.item.color}66`,
              }}
              onClick={() => onSelectItem?.(b.item)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectItem?.(b.item);
                }
              }}
              aria-label={b.label}
            >
              {isCheck ? (
                <button
                  type="button"
                  className={`check-circle ${checked ? "checked" : ""}`}
                  style={{ borderColor: b.item.color }}
                  onClick={(e) => {
                    e.stopPropagation();
                    void onToggle(b.item);
                  }}
                  aria-label={t("check")}
                />
              ) : (
                <span className="block-dot" style={{ background: b.item.color }} />
              )}
              <span className={`block-title ${checked ? "line-through opacity-60" : ""}`}>
                {b.item.icon} {b.label}
              </span>
              {b.item.isRecurring ? <span className="recur-icon">↻</span> : null}
            </div>
          );
        })}

        {showNow ? (
          <div className="now-line" style={{ top: (nowMinutes / 60) * HOUR_HEIGHT }}>
            <span className="now-pill">{now}</span>
            <div className="now-rule" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
