"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ensureLocalAccount, updateLocalAccount } from "@/lib/local/account";
import { bootstrapSync } from "@/lib/local/sync";
import { ensureWeekWeather, applyCitySelection } from "@/lib/local/weather-cache";
import { listItems, listEntriesForDate } from "@/lib/local/items";
import { listWeatherForDates } from "@/lib/local/weather-cache";
import { getWeekDays, toDateStr, todayStr } from "@/lib/utils/date";
import type {
  AllDayStripLayout,
  LocalAccount,
  LocalDailyWeather,
  LocalTrackerEntry,
  LocalTrackerItem,
  ThemeMode,
} from "@/lib/types";
import { useTheme } from "./ThemeProvider";
import { useI18n } from "./I18nProvider";

const ALLDAY_LAYOUT_KEY = "tracking_pal_allday_layout";
const ALLDAY_LAYOUTS: AllDayStripLayout[] = ["wrap", "scroll_bar", "scroll_clean"];
const DEFAULT_ALLDAY_LAYOUT: AllDayStripLayout = "scroll_clean";

function parseAllDayLayout(value: string | null): AllDayStripLayout | null {
  if (value && (ALLDAY_LAYOUTS as string[]).includes(value)) {
    return value as AllDayStripLayout;
  }
  return null;
}

interface AppCtx {
  ready: boolean;
  account: LocalAccount | null;
  selectedDate: string;
  setSelectedDate: (d: string) => void;
  items: LocalTrackerItem[];
  entries: LocalTrackerEntry[];
  weather: LocalDailyWeather[];
  cityPrompt: boolean;
  setCityPrompt: (v: boolean) => void;
  refresh: () => Promise<void>;
  saveAccount: (patch: Partial<LocalAccount>) => Promise<void>;
  requestGeolocation: () => Promise<void>;
  allDayLayout: AllDayStripLayout;
  setAllDayLayout: (layout: AllDayStripLayout) => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { setTheme } = useTheme();
  const { locale, setLocale, t } = useI18n();
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<LocalAccount | null>(null);
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [items, setItems] = useState<LocalTrackerItem[]>([]);
  const [entries, setEntries] = useState<LocalTrackerEntry[]>([]);
  const [weather, setWeather] = useState<LocalDailyWeather[]>([]);
  const [cityPrompt, setCityPrompt] = useState(false);
  const [allDayLayout, setAllDayLayoutState] =
    useState<AllDayStripLayout>(DEFAULT_ALLDAY_LAYOUT);

  useEffect(() => {
    const stored = parseAllDayLayout(localStorage.getItem(ALLDAY_LAYOUT_KEY));
    if (stored) setAllDayLayoutState(stored);
  }, []);

  const setAllDayLayout = useCallback((layout: AllDayStripLayout) => {
    setAllDayLayoutState(layout);
    localStorage.setItem(ALLDAY_LAYOUT_KEY, layout);
  }, []);

  const refresh = useCallback(async () => {
    const acc = await ensureLocalAccount();
    setAccount(acc);
    setTheme(acc.theme as ThemeMode);
    const [its, ents] = await Promise.all([
      listItems(true),
      listEntriesForDate(selectedDate),
    ]);
    setItems(its.filter((i) => !i.isArchived));
    setEntries(ents);
    const week = getWeekDays(selectedDate).map(toDateStr);
    const w = await listWeatherForDates(week);
    setWeather(w);
  }, [selectedDate, setTheme]);

  const requestGeolocation = useCallback(async () => {
    if (!navigator.geolocation) {
      setCityPrompt(true);
      return;
    }
    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            // Keep exact GPS; reverse-geocode suburb/town in the active UI locale
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            const res = await fetch(
              `/api/weather?lat=${lat}&lon=${lon}&locale=${encodeURIComponent(locale)}`,
            );
            const data = (await res.json()) as {
              city?: { name: string; latitude: number; longitude: number };
            };
            if (data.city) {
              await applyCitySelection({
                name: data.city.name,
                latitude: lat,
                longitude: lon,
              });
            } else {
              await applyCitySelection({
                name: t("current_location"),
                latitude: lat,
                longitude: lon,
              });
            }
            setCityPrompt(false);
            await refresh();
          } catch {
            setCityPrompt(true);
          }
          resolve();
        },
        () => {
          setCityPrompt(true);
          resolve();
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
      );
    });
  }, [locale, refresh, t]);

  useEffect(() => {
    if (account?.locale && account.locale !== locale) {
      setLocale(account.locale);
    }
  }, [account?.locale, locale, setLocale]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const acc = await ensureLocalAccount();
      if (cancelled) return;
      setAccount(acc);
      setTheme(acc.theme as ThemeMode);
      setSelectedDate(todayStr(acc.timezone));
      await bootstrapSync();
      if (!acc.defaultLat || !acc.defaultLon) {
        const asked = localStorage.getItem("tracking_pal_geo_asked");
        if (!asked) {
          localStorage.setItem("tracking_pal_geo_asked", "1");
          await requestGeolocation();
        } else {
          setCityPrompt(true);
        }
      } else {
        await ensureWeekWeather();
      }
      if (!cancelled) {
        await refresh();
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return;
    void refresh();
  }, [selectedDate, ready, refresh]);

  const saveAccount = useCallback(
    async (patch: Partial<LocalAccount>) => {
      const next = await updateLocalAccount(patch);
      setAccount(next);
      if (patch.theme) setTheme(patch.theme);
      void bootstrapSync();
    },
    [setTheme],
  );

  const value = useMemo(
    () => ({
      ready,
      account,
      selectedDate,
      setSelectedDate,
      items,
      entries,
      weather,
      cityPrompt,
      setCityPrompt,
      refresh,
      saveAccount,
      requestGeolocation,
      allDayLayout,
      setAllDayLayout,
    }),
    [
      ready,
      account,
      selectedDate,
      items,
      entries,
      weather,
      cityPrompt,
      refresh,
      saveAccount,
      requestGeolocation,
      allDayLayout,
      setAllDayLayout,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
