"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { FloatingNav } from "@/components/calendar/FloatingNav";
import {
  formatMonthLabel,
  weekdayChar,
  weekdayLabels,
} from "@/lib/i18n/format";
import {
  getMonthGrid,
  isToday,
  sameMonth,
  shiftMonth,
  toDateStr,
  parseDateStr,
} from "@/lib/utils/date";
import { listEntriesInRange } from "@/lib/local/items";
import { useEffect } from "react";
import { cn } from "@/lib/utils/cn";

export default function MonthPage() {
  const { selectedDate, setSelectedDate, ready } = useApp();
  const { t, locale } = useI18n();
  const [anchor, setAnchor] = useState(selectedDate);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const days = useMemo(() => getMonthGrid(anchor), [anchor]);
  const monthDate = parseDateStr(anchor);
  const weekdays = useMemo(() => weekdayLabels(locale), [locale]);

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
    <div className="page-scroll has-floating-nav safe-top">
      <header className="cal-header">
        <Link href="/" className="pill-btn" title={t("week_view")}>
          <span className="pill-btn-label">← {t("week_view")}</span>
        </Link>
        <div className="cal-header-actions">
          <button type="button" className="icon-btn" onClick={() => setAnchor(shiftMonth(anchor, -1))}>
            ‹
          </button>
          <span className="font-semibold pill-btn-label text-center">
            {formatMonthLabel(anchor, locale)}
          </span>
          <button type="button" className="icon-btn" onClick={() => setAnchor(shiftMonth(anchor, 1))}>
            ›
          </button>
        </div>
      </header>

      <div className="month-grid px-3">
        {weekdays.map((d) => (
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
              <span className="sr-only">{weekdayChar(d, locale)}</span>
            </button>
          );
        })}
      </div>
      <FloatingNav />
    </div>
  );
}