import { LOCALE_META, type AppLocale } from "./locales";

export function intlLocale(locale: AppLocale): string {
  return LOCALE_META[locale]?.intl || "en-US";
}

export function formatSelectedDate(dateStr: string, locale: AppLocale): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return new Intl.DateTimeFormat(intlLocale(locale), {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(d);
}

export function formatMonthLabel(dateStr: string, locale: AppLocale): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return new Intl.DateTimeFormat(intlLocale(locale), { month: "long" }).format(d);
}

/** Mon–Sun short weekday labels starting Monday */
export function weekdayLabels(locale: AppLocale): string[] {
  const fmt = new Intl.DateTimeFormat(intlLocale(locale), { weekday: "short" });
  // 2023-01-02 is Monday
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(2023, 0, 2 + i));
    return fmt.format(d);
  });
}

export function weekdayChar(date: Date, locale: AppLocale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { weekday: "narrow" }).format(date);
}

export function formatDateTime(date: Date, locale: AppLocale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
