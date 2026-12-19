"use client";

import { useMemo } from "react";
import { useI18n } from "@/components/common/I18nProvider";
import { weekdayLabels } from "@/lib/i18n/format";
import type { IsoWeekday } from "@/lib/utils/item-schedule";

export function WeekdayPicker({
  value,
  onChange,
  label,
}: {
  value: IsoWeekday;
  onChange: (weekday: IsoWeekday) => void;
  label?: string;
}) {
  const { t, locale } = useI18n();
  const labels = useMemo(() => weekdayLabels(locale), [locale]);

  return (
    <div className="mb-2">
      <label className="label">{label ?? t("record_weekday")}</label>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label ?? t("record_weekday")}>
        {labels.map((dayLabel, i) => {
          const weekday = (i + 1) as IsoWeekday;
          const on = value === weekday;
          return (
            <button
              key={weekday}
              type="button"
              className={`chip ${on ? "chip-on" : ""}`}
              aria-pressed={on}
              onClick={() => onChange(weekday)}
            >
              {dayLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
