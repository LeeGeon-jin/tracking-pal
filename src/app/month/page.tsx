"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useApp } from "@/components/common/AppProvider";
import { FloatingNav } from "@/components/calendar/FloatingNav";
import {
  formatMonthLabel,
  getMonthGrid,
  isToday,
  sameMonth,
  shiftMonth,
  toDateStr,
  weekdayChar,
  parseDateStr,
} from "@/lib/utils/date";
import { listEntriesInRange } from "@/lib/local/items";
import { useEffect } from "react";
import { cn } from "@/lib/utils/cn";

export default function MonthPage() {
  const { selectedDate, setSelectedDate, ready } = useApp();
  const [anchor, setAnchor] = useState(selectedDate);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const days = useMemo(() => getMonthGrid(anchor), [anchor]);
  const monthDate = parseDateStr(anchor);

  useEffect(() => {
    setAnchor(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    if (!ready) return;
    const grid = getMonthGrid(anchor);
    const start = toDateStr(grid[0]);
    const end = toDateStr(grid[grid.length - 1]);
    void listEntriesInRange(start, end).then((entries) => {
      setMarked(new Set(entries.map((e) => e.entryDate)));
    });
  }, [anchor, ready]);

  return (
    <div className="page-scroll safe-top">
      <header className="cal-header">
        <Link href="/" className="pill-btn">
          ← 周视图
        </Link>
        <div className="flex items-center gap-2">
          <button className="icon-btn" onClick={() => setAnchor(shiftMonth(anchor, -1))}>
            ‹
          </button>
          <span className="font-semibold">{formatMonthLabel(anchor)}</span>
          <button className="icon-btn" onClick={() => setAnchor(shiftMonth(anchor, 1))}>
            ›
          </button>
        </div>
      </header>

      <div className="month-grid px-3">
        {["一", "二", "三", "四", "五", "六", "日"].map((d) => (
          <div key={d} className="month-weekday">
            {d}
          </div>
        ))}
        {days.map((d) => {
          const key = toDateStr(d);
          const inMonth = sameMonth(d, monthDate);
          const today = isToday(d);
          const selected = key === selectedDate;
          return (
            <button
              key={key}
              className={cn(
                "month-cell",
                !inMonth && "opacity-35",
                today && "month-cell-today",
                selected && "month-cell-selected",
              )}
              onClick={() => {
                setSelectedDate(key);
                window.location.href = "/";
              }}
            >
              <span>{d.getDate()}</span>
              {marked.has(key) ? <span className="month-dot" /> : null}
              <span className="sr-only">{weekdayChar(d)}</span>
            </button>
          );
        })}
      </div>
      <FloatingNav />
    </div>
  );
}
