"use client";

import { useApp } from "@/components/common/AppProvider";
import { weatherEmoji } from "@/lib/weather/labels";
import { extractNumeric } from "@/lib/analytics/compute";

export function AllDayStrip() {
  const { selectedDate, items, entries, weather, account } = useApp();
  const dayWeather = weather.find((w) => w.weatherDate === selectedDate);
  const allDayItems = items.filter((i) => i.displayZone === "all_day");

  return (
    <div className="allday-strip">
      {dayWeather ? (
        <div className="allday-chip weather-chip">
          <span>
            {weatherEmoji(dayWeather.weatherCode)} {dayWeather.weatherLabel}
          </span>
          <span className="text-[var(--text-secondary)]">
            {dayWeather.tempMin != null && dayWeather.tempMax != null
              ? `${Math.round(dayWeather.tempMin)}~${Math.round(dayWeather.tempMax)}°`
              : ""}
            {dayWeather.humidityAvg != null ? ` · 湿${Math.round(dayWeather.humidityAvg)}%` : ""}
          </span>
          {account?.defaultCity ? (
            <span className="text-[var(--text-tertiary)]">{account.defaultCity}</span>
          ) : null}
        </div>
      ) : (
        <div className="allday-chip weather-chip text-[var(--text-secondary)]">
          天气加载中 / 未设置城市
        </div>
      )}
      {allDayItems.map((item) => {
        const entry = entries.find((e) => e.itemId === item.id);
        let summary = "未记录";
        if (entry) {
          const n = extractNumeric(entry, item);
          if (item.fieldType === "rating") summary = `${entry.valueJson.score ?? n}/5`;
          else if (item.fieldType === "number")
            summary = `${entry.valueJson.value ?? n}${item.fieldSchema.unit || ""}`;
          else if (item.fieldType === "composite") summary = "已记录";
          else if (item.fieldType === "tags")
            summary = ((entry.valueJson.tags as string[]) || []).slice(0, 2).join("·") || "已记录";
          else if (item.fieldType === "text")
            summary = String(entry.valueJson.text || entry.note || "已记录").slice(0, 12);
          else summary = "已记录";
        }
        return (
          <div key={item.id} className="allday-chip" style={{ borderLeftColor: item.color }}>
            <span>
              {item.icon} {item.name}
            </span>
            <span className="text-[var(--text-secondary)]">{summary}</span>
          </div>
        );
      })}
    </div>
  );
}
