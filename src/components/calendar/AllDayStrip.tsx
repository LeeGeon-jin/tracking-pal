"use client";

import Link from "next/link";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { weatherEmoji, weatherLabelFromCode } from "@/lib/weather/labels";
import { extractNumeric } from "@/lib/analytics/compute";
import { isItemShownOnDate } from "@/lib/utils/item-schedule";
import type { LocalTrackerItem } from "@/lib/types";

export function AllDayStrip({
  onSelectItem,
}: {
  onSelectItem?: (item: LocalTrackerItem) => void;
}) {
  const { selectedDate, items, entries, weather, account, allDayLayout } = useApp();
  const { t, locale } = useI18n();
  const dayWeather = weather.find((w) => w.weatherDate === selectedDate);
  const allDayItems = items.filter((i) => {
    if (i.displayZone !== "all_day") return false;
    const hasEntry = entries.some((e) => e.itemId === i.id);
    return isItemShownOnDate(i, selectedDate, { hasEntry });
  });

  const layoutClass =
    allDayLayout === "wrap"
      ? "allday-strip allday-strip--wrap"
      : allDayLayout === "scroll_bar"
        ? "allday-strip allday-strip--scroll-bar"
        : "allday-strip allday-strip--scroll-clean";

  return (
    <div className={layoutClass}>
      {dayWeather ? (
        <Link
          href="/settings"
          className="allday-chip weather-chip allday-chip-tap"
          aria-label={t("settings")}
        >
          <span>
            {weatherEmoji(dayWeather.weatherCode)}{" "}
            {weatherLabelFromCode(dayWeather.weatherCode, locale)}
          </span>
          <span className="text-[var(--text-secondary)]">
            {dayWeather.tempMin != null && dayWeather.tempMax != null
              ? `${Math.round(dayWeather.tempMin)}~${Math.round(dayWeather.tempMax)}°`
              : ""}
            {dayWeather.humidityAvg != null
              ? ` · ${t("humidity_short", { n: Math.round(dayWeather.humidityAvg) })}`
              : ""}
          </span>
          {account?.defaultCity ? (
            <span className="text-[var(--text-tertiary)]">{account.defaultCity}</span>
          ) : null}
        </Link>
      ) : (
        <Link
          href="/settings"
          className="allday-chip weather-chip allday-chip-tap text-[var(--text-secondary)]"
          aria-label={t("settings")}
        >
          {t("weather_loading")}
        </Link>
      )}
      {allDayItems.map((item) => {
        const entry = entries.find((e) => e.itemId === item.id);
        let summary = t("not_recorded");
        if (entry) {
          const n = extractNumeric(entry, item);
          if (item.fieldType === "rating") summary = `${entry.valueJson.score ?? n}/5`;
          else if (item.fieldType === "number")
            summary = `${entry.valueJson.value ?? n}${item.fieldSchema.unit || ""}`;
          else if (item.fieldType === "composite") summary = t("recorded");
          else if (item.fieldType === "tags")
            summary =
              ((entry.valueJson.tags as string[]) || []).slice(0, 2).join("·") ||
              t("recorded");
          else if (item.fieldType === "text")
            summary = String(entry.valueJson.text || entry.note || t("recorded")).slice(0, 12);
          else summary = t("recorded");
        }
        return (
          <button
            key={item.id}
            type="button"
            className="allday-chip allday-chip-tap"
            style={{ borderLeftColor: item.color }}
            onClick={() => onSelectItem?.(item)}
            aria-label={`${item.name} — ${summary}`}
          >
            <span>
              {item.icon} {item.name}
            </span>
            <span className="text-[var(--text-secondary)]">{summary}</span>
          </button>
        );
      })}
    </div>
  );
}
