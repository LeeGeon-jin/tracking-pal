"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { useTheme } from "@/components/common/ThemeProvider";
import { AllDayLayoutPreview } from "@/components/settings/AllDayLayoutPreview";
import { backupFilename, type ImportMode } from "@/lib/backup/schema";
import { buildRecoveryUrl } from "@/lib/local/account";
import {
  applyLocalImport,
  buildLocalBackup,
  downloadBackupJson,
  validateBackupFileText,
} from "@/lib/local/backup";
import { applyCitySelection } from "@/lib/local/weather-cache";
import { syncNow } from "@/lib/local/sync";
import { LOCALES, LOCALE_META, type AppLocale } from "@/lib/i18n/locales";
import { weekdayLabels } from "@/lib/i18n/format";
import type { AllDayStripLayout, ThemeMode } from "@/lib/types";
import type { MessageKey } from "@/lib/i18n/messages/en";
import type { BackupDocument } from "@/lib/backup/schema";

const ALLDAY_LAYOUT_OPTIONS: {
  value: AllDayStripLayout;
  titleKey: MessageKey;
  descKey: MessageKey;
}[] = [
  {
    value: "wrap",
    titleKey: "allday_layout_wrap",
    descKey: "allday_layout_wrap_desc",
  },
  {
    value: "scroll_bar",
    titleKey: "allday_layout_scroll_bar",
    descKey: "allday_layout_scroll_bar_desc",
  },
  {
    value: "scroll_clean",
    titleKey: "allday_layout_scroll_clean",
    descKey: "allday_layout_scroll_clean_desc",
  },
];

export default function SettingsPage() {
  const { account, saveAccount, refresh, setCityPrompt, allDayLayout, setAllDayLayout } =
    useApp();
  const { theme, setTheme } = useTheme();
  const { t, locale, setLocale } = useI18n();
  const [recoveryUrl, setRecoveryUrl] = useState("");
  const [toast, setToast] = useState("");
  const [cityQ, setCityQ] = useState("");
  const [langQ, setLangQ] = useState("");
  const [cities, setCities] = useState<
    { name: string; latitude: number; longitude: number; label: string }[]
  >([]);
  const [pushStatus, setPushStatus] = useState("");
  const [calendarOrigin, setCalendarOrigin] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [pendingBackup, setPendingBackup] = useState<BackupDocument | null>(null);
  const [importError, setImportError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dailyTime, setDailyTime] = useState("21:30");
  const [weeklyWeekday, setWeeklyWeekday] = useState(7);
  const [weeklyTime, setWeeklyTime] = useState("20:00");
  const [monthlyDay, setMonthlyDay] = useState(1);
  const [monthlyTime, setMonthlyTime] = useState("20:00");

  const weekdays = useMemo(() => weekdayLabels(locale), [locale]);

  const calendarUrls = useMemo(() => {
    if (!account?.token || !calendarOrigin) {
      return { https: "", webcal: "", google: "" };
    }
    const https = `${calendarOrigin}/api/calendar.ics?token=${encodeURIComponent(account.token)}`;
    const host = calendarOrigin.replace(/^https?:\/\//i, "");
    const webcal = `webcal://${host}/api/calendar.ics?token=${encodeURIComponent(account.token)}`;
    const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;
    return { https, webcal, google };
  }, [account?.token, calendarOrigin]);

  const filteredLocales = useMemo(() => {
    const q = langQ.trim().toLowerCase();
    if (!q) return LOCALES;
    return LOCALES.filter((code) => {
      const meta = LOCALE_META[code];
      return (
        code.toLowerCase().includes(q) ||
        meta.nativeName.toLowerCase().includes(q) ||
        meta.englishName.toLowerCase().includes(q) ||
        meta.intl.toLowerCase().includes(q)
      );
    });
  }, [langQ]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setCalendarOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (!account) return;
    setRecoveryUrl(buildRecoveryUrl(account.token));
    setDailyTime(account.reminderDailyTime || "21:30");
    setWeeklyWeekday(account.reminderWeeklyRule?.weekday || 7);
    setWeeklyTime(account.reminderWeeklyRule?.time || "20:00");
    setMonthlyDay(account.reminderMonthlyRule?.day || 1);
    setMonthlyTime(account.reminderMonthlyRule?.time || "20:00");
  }, [account]);

  async function changeTheme(mode: ThemeMode) {
    setTheme(mode);
    await saveAccount({ theme: mode });
  }

  async function changeLanguage(code: AppLocale) {
    setLocale(code);
    await saveAccount({ locale: code });
  }

  async function saveReminders() {
    await saveAccount({
      reminderDailyTime: dailyTime,
      reminderWeeklyRule: { weekday: weeklyWeekday, time: weeklyTime },
      reminderMonthlyRule: { day: monthlyDay, time: monthlyTime },
    });
    setToast(t("reminders_saved"));
    setTimeout(() => setToast(""), 2000);
  }

  async function subscribePush() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushStatus(t("push_unsupported"));
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setPushStatus(t("push_denied"));
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    const keyRes = await fetch("/api/push/subscribe");
    const { publicKey } = (await keyRes.json()) as { publicKey: string | null };
    if (!publicKey) {
      setPushStatus(t("push_no_vapid"));
      return;
    }
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
    const json = sub.toJSON();
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${account?.token}`,
      },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: json.keys,
        userAgent: navigator.userAgent,
      }),
    });
    setPushStatus(t("push_subscribed"));
  }

  function downloadIcs() {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Tracking Pal//EN",
      "CALSCALE:GREGORIAN",
      icsEvent(t("ics_daily"), dailyTime, "DAILY"),
      icsEvent(t("ics_weekly"), weeklyTime, "WEEKLY", weeklyWeekday),
      icsEvent(t("ics_monthly"), monthlyTime, "MONTHLY", undefined, monthlyDay),
      "END:VCALENDAR",
    ];
    const blob = new Blob([lines.filter(Boolean).join("\r\n")], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tracking-pal-reminders.ics";
    a.click();
    URL.revokeObjectURL(url);
  }

  function showToast(message: string, ms = 2500) {
    setToast(message);
    setTimeout(() => setToast(""), ms);
  }

  async function exportAllData() {
    if (!account || backupBusy) return;
    setBackupBusy(true);
    try {
      // Prefer authenticated API export when the cloud DB is available.
      // Fall back to a complete local IndexedDB snapshot (includes AllDayStrip layout).
      let doc: BackupDocument | null = null;
      let filename = backupFilename();
      try {
        const res = await fetch("/api/account/export", {
          headers: { Authorization: `Bearer ${account.token}` },
        });
        if (res.ok) {
          const cd = res.headers.get("Content-Disposition") || "";
          const match = cd.match(/filename="([^"]+)"/i);
          if (match?.[1]) filename = match[1];
          const serverDoc = (await res.json()) as BackupDocument;
          const local = await buildLocalBackup();
          doc = {
            ...serverDoc,
            preferences: { ...serverDoc.preferences, ...local.preferences },
            items: local.items.length ? local.items : serverDoc.items,
            entries: local.entries.length ? local.entries : serverDoc.entries,
            weather: local.weather.length ? local.weather : serverDoc.weather,
          };
        }
      } catch {
        /* offline / no DB */
      }
      if (!doc) doc = await buildLocalBackup();
      downloadBackupJson(doc, filename);
      showToast(t("backup_export_ok"));
    } finally {
      setBackupBusy(false);
    }
  }

  async function onBackupFileChosen(file: File | null) {
    setImportError("");
    setPendingBackup(null);
    if (!file) return;
    const text = await file.text();
    const parsed = validateBackupFileText(text);
    if (!parsed.ok) {
      setImportError(t("backup_invalid"));
      return;
    }
    setPendingBackup(parsed.data);
  }

  async function confirmImport() {
    if (!account || !pendingBackup || backupBusy) return;
    if (importMode === "overwrite") {
      const ok = window.confirm(t("backup_overwrite_confirm"));
      if (!ok) return;
    }
    setBackupBusy(true);
    setImportError("");
    try {
      // Always apply locally first (source of truth on device).
      const summary = await applyLocalImport(pendingBackup, importMode);

      // Mirror to cloud when available.
      try {
        await fetch("/api/account/import", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${account.token}`,
          },
          body: JSON.stringify({ mode: importMode, backup: pendingBackup }),
        });
      } catch {
        /* offline / no DB — local import already done */
      }

      const prefs = pendingBackup.preferences;
      setTheme(prefs.theme);
      if (prefs.locale) setLocale(prefs.locale as AppLocale);
      if (prefs.allDayLayout) setAllDayLayout(prefs.allDayLayout);

      await refresh();
      void syncNow();
      setPendingBackup(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      showToast(
        t("backup_import_ok", {
          items: summary.items,
          entries: summary.entries,
        }),
        3500,
      );
    } catch {
      setImportError(t("backup_invalid"));
    } finally {
      setBackupBusy(false);
    }
  }

  return (
    <div className="page-scroll safe-top">
      <header className="cal-header">
        <Link href="/" className="pill-btn" title={t("calendar")}>
          <span className="pill-btn-label">← {t("calendar")}</span>
        </Link>
        <button
          type="button"
          className="pill-btn"
          onClick={async () => {
            const ok = await syncNow();
            setToast(ok ? t("sync_ok") : t("sync_offline"));
            setTimeout(() => setToast(""), 2500);
            await refresh();
          }}
        >
          <span className="pill-btn-label">{t("sync_now")}</span>
        </button>
      </header>

      <div className="px-4 space-y-6">
        <div>
          <h1 className="page-title">{t("settings_title")}</h1>
          <p className="page-sub">{t("brand_full")}</p>
        </div>

        <section>
          <h2 className="section-title">{t("theme")}</h2>
          <div className="flex gap-2">
            {(
              [
                ["system", "theme_system"],
                ["light", "theme_light"],
                ["dark", "theme_dark"],
              ] as const
            ).map(([v, labelKey]) => (
              <button
                key={v}
                className={`chip ${theme === v ? "chip-on" : ""}`}
                onClick={() => void changeTheme(v)}
              >
                {t(labelKey)}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="section-title">{t("allday_layout")}</h2>
          <div className="allday-layout-options" role="radiogroup" aria-label={t("allday_layout")}>
            {ALLDAY_LAYOUT_OPTIONS.map((opt) => {
              const selected = allDayLayout === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`allday-layout-option${selected ? " allday-layout-option-on" : ""}`}
                  onClick={() => setAllDayLayout(opt.value)}
                >
                  <div className="allday-layout-option-copy">
                    <span className="allday-layout-option-title">{t(opt.titleKey)}</span>
                    <span className="allday-layout-option-desc">{t(opt.descKey)}</span>
                  </div>
                  <AllDayLayoutPreview layout={opt.value} />
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h2 className="section-title">{t("language")}</h2>
          <input
            className="field mb-2"
            placeholder={t("language_search")}
            value={langQ}
            onChange={(e) => setLangQ(e.target.value)}
          />
          <div
            className="flex flex-wrap gap-2 max-h-48 overflow-y-auto"
            role="listbox"
            aria-label={t("language")}
          >
            {filteredLocales.map((code) => (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={locale === code}
                className={`chip ${locale === code ? "chip-on" : ""}`}
                onClick={() => void changeLanguage(code)}
              >
                {LOCALE_META[code].nativeName}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="section-title">{t("default_city")}</h2>
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            {t("current_city", { city: account?.defaultCity || t("not_set") })}
            {account?.defaultLat != null
              ? ` (${account.defaultLat.toFixed(4)}, ${account.defaultLon?.toFixed(4)})`
              : ""}
          </p>
          <div className="flex gap-2 mb-2">
            <input
              className="field flex-1"
              placeholder={t("search_city")}
              value={cityQ}
              onChange={(e) => setCityQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  void (async () => {
                    const res = await fetch(
                      `/api/weather/search?q=${encodeURIComponent(cityQ)}&locale=${encodeURIComponent(locale)}`,
                    );
                    const data = (await res.json()) as { cities: typeof cities };
                    setCities(data.cities || []);
                  })();
                }
              }}
            />
            <button
              className="pill-btn"
              onClick={async () => {
                const res = await fetch(
                  `/api/weather/search?q=${encodeURIComponent(cityQ)}&locale=${encodeURIComponent(locale)}`,
                );
                const data = (await res.json()) as { cities: typeof cities };
                setCities(data.cities || []);
              }}
            >
              {t("search")}
            </button>
          </div>
          <div className="space-y-2 mb-2">
            {cities.map((c) => (
              <button
                key={`${c.latitude}-${c.longitude}-${c.label}`}
                className="pill-row w-full text-left"
                onClick={async () => {
                  await applyCitySelection(c);
                  await refresh();
                  setCities([]);
                  setToast(t("city_updated"));
                  setTimeout(() => setToast(""), 2000);
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
          <button className="text-sm text-[var(--accent)]" onClick={() => setCityPrompt(true)}>
            {t("open_city_wizard")}
          </button>
        </section>

        <section>
          <h2 className="section-title">{t("reminders")}</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-3">
            {t("reminders_help", { tz: account?.timezone || t("local_tz") })}
          </p>
          <label className="label">{t("daily_reminder")}</label>
          <input
            className="field mb-2"
            type="time"
            value={dailyTime}
            onChange={(e) => setDailyTime(e.target.value)}
          />
          <label className="label">{t("weekly_reminder")}</label>
          <div className="flex gap-2 mb-2">
            <select
              className="field"
              value={weeklyWeekday}
              onChange={(e) => setWeeklyWeekday(Number(e.target.value))}
            >
              {weekdays.map((d, i) => (
                <option key={d} value={i + 1}>
                  {t("weekday_prefix")}
                  {d}
                </option>
              ))}
            </select>
            <input
              className="field"
              type="time"
              value={weeklyTime}
              onChange={(e) => setWeeklyTime(e.target.value)}
            />
          </div>
          <label className="label">{t("monthly_reminder")}</label>
          <div className="flex gap-2 mb-3">
            <input
              className="field"
              type="number"
              min={1}
              max={28}
              value={monthlyDay}
              onChange={(e) => setMonthlyDay(Number(e.target.value))}
            />
            <input
              className="field"
              type="time"
              value={monthlyTime}
              onChange={(e) => setMonthlyTime(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="pill-btn pill-accent" onClick={() => void saveReminders()}>
              {t("save_reminders")}
            </button>
            <button className="pill-btn" onClick={() => void subscribePush()}>
              {t("enable_push")}
            </button>
            <button className="pill-btn" onClick={downloadIcs}>
              {t("download_ics")}
            </button>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-2">
            {pushStatus || t("push_none")}
          </p>
        </section>

        <section>
          <h2 className="section-title">{t("calendar_subscription")}</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-3">
            {t("calendar_subscription_help")}
          </p>
          <div className="list-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
            <div className="text-xs break-all text-[var(--text-secondary)]">
              {calendarUrls.https || "…"}
            </div>
            <div className="flex flex-col gap-2 mt-3">
              <button
                type="button"
                className="pill-btn pill-accent w-full justify-center"
                disabled={!calendarUrls.https}
                onClick={async () => {
                  if (!calendarUrls.https) return;
                  await navigator.clipboard.writeText(calendarUrls.https);
                  setToast(t("subscription_link_copied"));
                  setTimeout(() => setToast(""), 2000);
                }}
              >
                {t("copy_subscription_link")}
              </button>
              <a
                className="pill-btn w-full justify-center text-center"
                href={calendarUrls.webcal || undefined}
                aria-disabled={!calendarUrls.webcal}
              >
                {t("subscribe_apple_calendar")}
              </a>
              <a
                className="pill-btn w-full justify-center text-center"
                href={calendarUrls.google || undefined}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={!calendarUrls.google}
              >
                {t("subscribe_google_calendar")}
              </a>
            </div>
          </div>
        </section>

        <section>
          <h2 className="section-title">{t("account_recovery")}</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-2">{t("account_recovery_help")}</p>
          <div className="list-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
            <div className="text-xs break-all text-[var(--text-secondary)]">{recoveryUrl}</div>
            <div className="flex gap-2 mt-2">
              <button
                className="pill-btn flex-1 justify-center"
                onClick={async () => {
                  await navigator.clipboard.writeText(recoveryUrl);
                  setToast(t("link_copied"));
                  setTimeout(() => setToast(""), 2000);
                }}
              >
                {t("copy_link")}
              </button>
              <button
                className="pill-btn flex-1 justify-center"
                onClick={async () => {
                  if (!account) return;
                  await navigator.clipboard.writeText(account.token);
                  setToast(t("code_copied"));
                  setTimeout(() => setToast(""), 2000);
                }}
              >
                {t("copy_code")}
              </button>
            </div>
          </div>
          <Link href="/recover" className="text-sm text-[var(--accent)] inline-block mt-2">
            {t("open_recover")}
          </Link>
        </section>

        <section>
          <h2 className="section-title">{t("backup_data")}</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-2">{t("backup_data_help")}</p>
          <div
            className="list-card"
            style={{ flexDirection: "column", alignItems: "stretch", minWidth: 0 }}
          >
            <button
              type="button"
              className="pill-btn pill-accent w-full justify-center"
              disabled={backupBusy || !account}
              onClick={() => void exportAllData()}
            >
              {backupBusy ? t("backup_exporting") : t("backup_export")}
            </button>

            <div className="mt-3 space-y-2" style={{ minWidth: 0 }}>
              <p className="text-xs text-[var(--text-secondary)]">{t("backup_import_mode")}</p>
              <div className="flex flex-wrap gap-2" style={{ minWidth: 0 }}>
                {(
                  [
                    ["merge", "backup_mode_merge"],
                    ["overwrite", "backup_mode_overwrite"],
                  ] as const
                ).map(([mode, titleKey]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`chip ${importMode === mode ? "chip-on" : ""}`}
                    style={{ maxWidth: "100%", minWidth: 0 }}
                    onClick={() => setImportMode(mode)}
                  >
                    <span className="block truncate">{t(titleKey)}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-[var(--text-secondary)]" style={{ overflowWrap: "anywhere" }}>
                {importMode === "merge"
                  ? t("backup_mode_merge_desc")
                  : t("backup_mode_overwrite_desc")}
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => void onBackupFileChosen(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              className="pill-btn w-full justify-center mt-3"
              disabled={backupBusy || !account}
              onClick={() => fileInputRef.current?.click()}
            >
              {t("backup_import_pick")}
            </button>

            {importError && (
              <p className="text-xs text-[var(--danger,#ff3b30)] mt-2" style={{ overflowWrap: "anywhere" }}>
                {importError}
              </p>
            )}

            {pendingBackup && (
              <div className="mt-3 flex flex-col gap-2" style={{ minWidth: 0 }}>
                <p className="text-xs text-[var(--text-secondary)]" style={{ overflowWrap: "anywhere" }}>
                  {t("backup_ready", {
                    items: pendingBackup.items.length,
                    entries: pendingBackup.entries.length,
                  })}
                </p>
                <div className="flex gap-2" style={{ minWidth: 0 }}>
                  <button
                    type="button"
                    className="pill-btn flex-1 justify-center"
                    disabled={backupBusy}
                    onClick={() => {
                      setPendingBackup(null);
                      setImportError("");
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                  >
                    {t("backup_import_cancel")}
                  </button>
                  <button
                    type="button"
                    className="pill-btn pill-accent flex-1 justify-center"
                    disabled={backupBusy}
                    onClick={() => void confirmImport()}
                  >
                    {backupBusy ? t("backup_importing") : t("backup_import_confirm")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function icsEvent(
  summary: string,
  time: string,
  freq: "DAILY" | "WEEKLY" | "MONTHLY",
  byDay?: number,
  byMonthDay?: number,
) {
  const [hh, mm] = time.split(":");
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const dayMap = ["", "MO", "TU", "WE", "TH", "FR", "SA", "SU"];
  let rrule = `FREQ=${freq}`;
  if (freq === "WEEKLY" && byDay) rrule += `;BYDAY=${dayMap[byDay]}`;
  if (freq === "MONTHLY" && byMonthDay) rrule += `;BYMONTHDAY=${byMonthDay}`;
  const start = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}T${hh}${mm}00`;
  return [
    "BEGIN:VEVENT",
    `UID:${freq}-${hh}${mm}@tracking-pal`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    `RRULE:${rrule}`,
    `SUMMARY:${summary}`,
    "END:VEVENT",
  ].join("\r\n");
}