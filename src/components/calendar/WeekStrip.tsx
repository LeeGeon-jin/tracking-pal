"use client";

import { useRef } from "react";
import { useApp } from "@/components/common/AppProvider";
import {
  approxLunarLabel,
  getWeekDays,
  isToday,
  shiftWeek,
  toDateStr,
  weekdayChar,
} from "@/lib/utils/date";
import { cn } from "@/lib/utils/cn";

export function WeekStrip() {
  const { selectedDate, setSelectedDate } = useApp();
  const days = getWeekDays(selectedDate);
  const touchX = useRef<number | null>(null);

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
          <button
            key={key}
            className="week-day"
            onClick={() => setSelectedDate(key)}
          >
            <span className="week-weekday">{weekdayChar(d)}</span>
            <span
              className={cn(
                "week-date",
                today && "week-date-today",
                selected && !today && "week-date-selected",
              )}
            >
              {d.getDate()}
            </span>
            <span className="week-lunar">{approxLunarLabel(key)}</span>
          </button>
        );
      })}
    </div>
  );
}
