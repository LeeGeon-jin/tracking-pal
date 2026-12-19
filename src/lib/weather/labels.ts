import type { AppLocale } from "@/lib/i18n/locales";
import { translate, type MessageKey } from "@/lib/i18n/messages/catalog";

function weatherKey(code: number): MessageKey {
  if (code === 0) return "weather_clear";
  if (code === 1) return "weather_mainly_clear";
  if (code === 2) return "weather_partly_cloudy";
  if (code === 3) return "weather_overcast";
  if (code === 45 || code === 48) return "weather_fog";
  if (code >= 51 && code <= 57) return "weather_drizzle";
  if (code >= 61 && code <= 67) return "weather_rain";
  if (code >= 71 && code <= 77) return "weather_snow";
  if (code >= 80 && code <= 82) return "weather_showers";
  if (code >= 85 && code <= 86) return "weather_snow_showers";
  if (code >= 95 && code <= 99) return "weather_thunderstorm";
  return "weather_unknown";
}

export function weatherLabelFromCode(code: number, locale: AppLocale = "en"): string {
  return translate(locale, weatherKey(code));
}

export function weatherEmoji(code: number): string {
  if (code === 0 || code === 1) return "☀️";
  if (code === 2) return "⛅";
  if (code === 3) return "☁️";
  if (code === 45 || code === 48) return "🌫️";
  if (code >= 51 && code <= 67) return "🌧️";
  if (code >= 71 && code <= 77) return "❄️";
  if (code >= 80 && code <= 82) return "🌦️";
  if (code >= 95) return "⛈️";
  return "🌡️";
}
