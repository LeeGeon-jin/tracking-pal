export const LOCALES = [
  "bg",
  "cs",
  "da",
  "de",
  "el",
  "en",
  "es",
  "et",
  "fi",
  "fil",
  "fr",
  "ga",
  "hr",
  "hu",
  "id",
  "it",
  "ja",
  "km",
  "ko",
  "lt",
  "lv",
  "ms",
  "mt",
  "nl",
  "pl",
  "pt",
  "ro",
  "ru",
  "sk",
  "sl",
  "sv",
  "th",
  "vi",
  "zh",
  "zh-TW",
] as const;

export type AppLocale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = "en";

export interface LocaleMeta {
  code: AppLocale;
  nativeName: string;
  /** English name for search */
  englishName: string;
  /** BCP-47 tag for Intl / date formatting */
  intl: string;
  /** Web Speech API lang */
  speech: string;
}

export const LOCALE_META: Record<AppLocale, LocaleMeta> = {
  bg: { code: "bg", nativeName: "Български", englishName: "Bulgarian", intl: "bg-BG", speech: "bg-BG" },
  cs: { code: "cs", nativeName: "Čeština", englishName: "Czech", intl: "cs-CZ", speech: "cs-CZ" },
  da: { code: "da", nativeName: "Dansk", englishName: "Danish", intl: "da-DK", speech: "da-DK" },
  de: { code: "de", nativeName: "Deutsch", englishName: "German", intl: "de-DE", speech: "de-DE" },
  el: { code: "el", nativeName: "Ελληνικά", englishName: "Greek", intl: "el-GR", speech: "el-GR" },
  en: { code: "en", nativeName: "English", englishName: "English", intl: "en-US", speech: "en-US" },
  es: { code: "es", nativeName: "Español", englishName: "Spanish", intl: "es-ES", speech: "es-ES" },
  et: { code: "et", nativeName: "Eesti", englishName: "Estonian", intl: "et-EE", speech: "et-EE" },
  fi: { code: "fi", nativeName: "Suomi", englishName: "Finnish", intl: "fi-FI", speech: "fi-FI" },
  fil: { code: "fil", nativeName: "Filipino", englishName: "Filipino", intl: "fil-PH", speech: "fil-PH" },
  fr: { code: "fr", nativeName: "Français", englishName: "French", intl: "fr-FR", speech: "fr-FR" },
  ga: { code: "ga", nativeName: "Gaeilge", englishName: "Irish", intl: "ga-IE", speech: "ga-IE" },
  hr: { code: "hr", nativeName: "Hrvatski", englishName: "Croatian", intl: "hr-HR", speech: "hr-HR" },
  hu: { code: "hu", nativeName: "Magyar", englishName: "Hungarian", intl: "hu-HU", speech: "hu-HU" },
  id: { code: "id", nativeName: "Bahasa Indonesia", englishName: "Indonesian", intl: "id-ID", speech: "id-ID" },
  it: { code: "it", nativeName: "Italiano", englishName: "Italian", intl: "it-IT", speech: "it-IT" },
  ja: { code: "ja", nativeName: "日本語", englishName: "Japanese", intl: "ja-JP", speech: "ja-JP" },
  km: { code: "km", nativeName: "ភាសាខ្មែរ", englishName: "Khmer", intl: "km-KH", speech: "km-KH" },
  ko: { code: "ko", nativeName: "한국어", englishName: "Korean", intl: "ko-KR", speech: "ko-KR" },
  lt: { code: "lt", nativeName: "Lietuvių", englishName: "Lithuanian", intl: "lt-LT", speech: "lt-LT" },
  lv: { code: "lv", nativeName: "Latviešu", englishName: "Latvian", intl: "lv-LV", speech: "lv-LV" },
  ms: { code: "ms", nativeName: "Bahasa Melayu", englishName: "Malay", intl: "ms-MY", speech: "ms-MY" },
  mt: { code: "mt", nativeName: "Malti", englishName: "Maltese", intl: "mt-MT", speech: "mt-MT" },
  nl: { code: "nl", nativeName: "Nederlands", englishName: "Dutch", intl: "nl-NL", speech: "nl-NL" },
  pl: { code: "pl", nativeName: "Polski", englishName: "Polish", intl: "pl-PL", speech: "pl-PL" },
  pt: { code: "pt", nativeName: "Português", englishName: "Portuguese", intl: "pt-PT", speech: "pt-PT" },
  ro: { code: "ro", nativeName: "Română", englishName: "Romanian", intl: "ro-RO", speech: "ro-RO" },
  ru: { code: "ru", nativeName: "Русский", englishName: "Russian", intl: "ru-RU", speech: "ru-RU" },
  sk: { code: "sk", nativeName: "Slovenčina", englishName: "Slovak", intl: "sk-SK", speech: "sk-SK" },
  sl: { code: "sl", nativeName: "Slovenščina", englishName: "Slovenian", intl: "sl-SI", speech: "sl-SI" },
  sv: { code: "sv", nativeName: "Svenska", englishName: "Swedish", intl: "sv-SE", speech: "sv-SE" },
  th: { code: "th", nativeName: "ไทย", englishName: "Thai", intl: "th-TH", speech: "th-TH" },
  vi: { code: "vi", nativeName: "Tiếng Việt", englishName: "Vietnamese", intl: "vi-VN", speech: "vi-VN" },
  zh: { code: "zh", nativeName: "简体中文", englishName: "Chinese Simplified", intl: "zh-CN", speech: "zh-CN" },
  "zh-TW": { code: "zh-TW", nativeName: "繁體中文", englishName: "Chinese Traditional", intl: "zh-TW", speech: "zh-TW" },
};

export function isAppLocale(value: string): value is AppLocale {
  return (LOCALES as readonly string[]).includes(value);
}
