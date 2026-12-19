"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { detectBrowserLocale } from "@/lib/i18n/detect";
import { LOCALE_META, isAppLocale, type AppLocale } from "@/lib/i18n/locales";
import { translate, type MessageKey } from "@/lib/i18n/messages/catalog";

const STORAGE_KEY = "tracking_pal_locale";

interface I18nCtx {
  locale: AppLocale;
  setLocale: (locale: AppLocale) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  speechLang: string;
  intl: string;
}

const Ctx = createContext<I18nCtx | null>(null);

export function I18nProvider({
  children,
  initialLocale,
  onLocaleChange,
}: {
  children: React.ReactNode;
  initialLocale?: AppLocale | null;
  onLocaleChange?: (locale: AppLocale) => void;
}) {
  // Always start with "en" so SSR and first client paint match (avoids hydration mismatch).
  const [locale, setLocaleState] = useState<AppLocale>("en");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const fromStorage = stored && isAppLocale(stored) ? stored : null;
    const next = initialLocale || fromStorage || detectBrowserLocale();
    setLocaleState(next);
    document.documentElement.lang = LOCALE_META[next].intl;
    setHydrated(true);
    // Intentionally run once after mount to match SSR "en" first paint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (initialLocale && initialLocale !== locale) {
      setLocaleState(initialLocale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLocale, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = LOCALE_META[locale].intl;
    localStorage.setItem(STORAGE_KEY, locale);
  }, [locale, hydrated]);

  const setLocale = useCallback(
    (next: AppLocale) => {
      setLocaleState(next);
      localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.lang = LOCALE_META[next].intl;
      onLocaleChange?.(next);
    },
    [onLocaleChange],
  );

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) =>
      translate(locale, key, vars),
    [locale],
  );

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t,
      speechLang: LOCALE_META[locale].speech,
      intl: LOCALE_META[locale].intl,
    }),
    [locale, setLocale, t],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
