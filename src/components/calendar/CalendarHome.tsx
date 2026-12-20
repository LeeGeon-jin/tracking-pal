"use client";

import { useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { WeekStrip } from "./WeekStrip";
import { AllDayStrip } from "./AllDayStrip";
import { Timeline } from "./Timeline";
import { FloatingNav } from "./FloatingNav";
import { QuickAddSheet } from "./QuickAddSheet";
import { formatMonthLabel, formatSelectedDate } from "@/lib/i18n/format";
import { approxLunarLabel, shiftDay } from "@/lib/utils/date";

export function CalendarHome() {
  const { ready, selectedDate, setSelectedDate } = useApp();
  const { t, locale } = useI18n();
  const [addOpen, setAddOpen] = useState(false);
  const [preselectItemId, setPreselectItemId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const showLunar = locale === "zh" || locale === "zh-TW";

  function openQuickAdd(itemId?: string) {
    setPreselectItemId(itemId ?? null);
    setAddOpen(true);
  }

  function closeQuickAdd() {
    setAddOpen(false);
    setPreselectItemId(null);
  }

  if (!ready) {
    return (
      <div className="page-loading">
        <div className="brand-mark">{t("brand_name")}</div>
        <p className="text-[var(--text-secondary)] text-sm">{t("loading_local")}</p>
      </div>
    );
  }

  return (
    <div className="page-calendar">
      <header className="cal-header safe-top">
        <Link href="/month" className="pill-btn" title={formatMonthLabel(selectedDate, locale)}>
          <ChevronLeft />
          <span className="pill-btn-label">{formatMonthLabel(selectedDate, locale)}</span>
        </Link>
        <div className="pill-group" aria-label={t("add")}>
          <Link
            href="/month"
            className="icon-btn"
            aria-label={t("month_view")}
            title={t("month_view")}
          >
            <ListIcon />
          </Link>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("search")}
            onClick={() => setSearchOpen((v) => !v)}
          >
            <SearchIcon />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("add")}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openQuickAdd();
            }}
          >
            <PlusIcon />
          </button>
        </div>
      </header>

      {searchOpen && (
        <div className="px-4 pb-2">
          <input
            className="field"
            placeholder={t("search_placeholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      <WeekStrip />

      <div
        className="selected-header"
        onTouchStart={(e) => {
          (e.currentTarget as HTMLElement).dataset.x = String(e.touches[0].clientX);
        }}
        onTouchEnd={(e) => {
          const start = Number((e.currentTarget as HTMLElement).dataset.x || 0);
          const dx = e.changedTouches[0].clientX - start;
          if (Math.abs(dx) > 40) setSelectedDate(shiftDay(selectedDate, dx < 0 ? 1 : -1));
        }}
      >
        <div className="selected-title">{formatSelectedDate(selectedDate, locale)}</div>
        {showLunar ? (
          <div className="selected-sub">{approxLunarLabel(selectedDate)}</div>
        ) : null}
      </div>

      <AllDayStrip onSelectItem={(item) => openQuickAdd(item.id)} />
      <Timeline onSelectItem={(item) => openQuickAdd(item.id)} />
      <FloatingNav />
      <QuickAddSheet
        open={addOpen}
        initialItemId={preselectItemId}
        onClose={closeQuickAdd}
      />
    </div>
  );
}

function ChevronLeft() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}
function ListIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  );
}
function SearchIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3-3" />
    </svg>
  );
}
function PlusIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
