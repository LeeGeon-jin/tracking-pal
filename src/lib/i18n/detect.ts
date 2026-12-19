import { DEFAULT_LOCALE, isAppLocale, type AppLocale } from "./locales";

/**
 * Map browser language tags to the closest supported Tracking Pal locale.
 * zh-TW / zh-HK / zh-Hant → zh-TW; other zh* → zh; unsupported → en.
 */
export function matchLocale(tag: string): AppLocale | null {
  const raw = tag.trim().replace(/_/g, "-");
  if (!raw) return null;
  const lower = raw.toLowerCase();

  // Exact match (case-insensitive for primary + region)
  for (const code of [
    "zh-TW",
    "zh-CN",
    "zh-HK",
    "zh-MO",
    "zh-SG",
    "fil",
    "tl",
  ] as const) {
    if (lower === code.toLowerCase()) {
      if (code === "zh-TW" || code === "zh-HK" || code === "zh-MO") return "zh-TW";
      if (code.startsWith("zh")) return "zh";
      if (code === "fil" || code === "tl") return "fil";
    }
  }

  if (isAppLocale(raw)) return raw;
  // Try case variants like ZH-tw
  const parts = raw.split("-");
  const primary = parts[0].toLowerCase();
  const region = (parts[1] || "").toUpperCase();
  const script = (parts[1] || parts[2] || "").toLowerCase();

  if (primary === "zh") {
    if (
      region === "TW" ||
      region === "HK" ||
      region === "MO" ||
      script === "hant" ||
      lower.includes("hant")
    ) {
      return "zh-TW";
    }
    return "zh";
  }

  if (primary === "tl") return "fil";
  if (isAppLocale(primary)) return primary;

  // fil already handled; pt-BR → pt, en-GB → en, etc.
  if (isAppLocale(primary)) return primary;

  return null;
}

export function detectBrowserLocale(
  languages: readonly string[] | string | undefined = typeof navigator !== "undefined"
    ? navigator.languages?.length
      ? navigator.languages
      : [navigator.language]
    : ["en"],
): AppLocale {
  const list = typeof languages === "string" ? [languages] : [...(languages || [])];
  for (const tag of list) {
    const matched = matchLocale(tag);
    if (matched) return matched;
  }
  return DEFAULT_LOCALE;
}
