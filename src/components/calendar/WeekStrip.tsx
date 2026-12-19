"use client";

import { useRef } from "react";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { weekdayChar } from "@/lib/i18n/format";
import {
  approxLunarLabel,
  getWeekDays,
  isToday,
  shiftWeek,
  toDateStr,
} from "@/lib/utils/date";
import { cn } from "@/lib/utils/cn";

export function WeekStrip() {
  const { selectedDate, setSelectedDate } = useApp();
  const { locale } = useI18n();
  const days = getWeekDays(selectedDate);
  const touchX = useRef<number | null>(null);
  const showLunar = locale === "zh" || locale === "zh-TW";

  return (
    <div
      className="week-strip"
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) {
          setSelectedDate(shiftWeek(selectedDate, dx < 0 ? 1 : -1));
        }
        touchX.current = null;
      }}
    >
      {days.map((d) => {
        const key = toDateStr(d);
        const selected = key === selectedDate;
        const today = isToday(d);
        return (
          <button key={key} className="week-day" onClick={() => setSelectedDate(key)}>
            <span className="week-weekday">{weekdayChar(d, locale)}</span>
            <span
              className={cn(
                "week-date",
                today && "week-date-today",
                selected && !today && "week-date-selected",
              )}
            >
              {d.getDate()}
            </span>
            {showLunar ? (
              <span className="week-lunar">{approxLunarLabel(key)}</span>
            ) : (
              <span className="week-lunar">&nbsp;</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
