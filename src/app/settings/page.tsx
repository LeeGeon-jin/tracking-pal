"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FloatingNav } from "@/components/calendar/FloatingNav";
import { useApp } from "@/components/common/AppProvider";
import { useTheme } from "@/components/common/ThemeProvider";
import { buildRecoveryUrl } from "@/lib/local/account";
import { applyCitySelection } from "@/lib/local/weather-cache";
import { syncNow } from "@/lib/local/sync";
import type { ThemeMode } from "@/lib/types";

export default function SettingsPage() {
  const { account, saveAccount, refresh, setCityPrompt } = useApp();
  const { theme, setTheme } = useTheme();
  const [recoveryUrl, setRecoveryUrl] = useState("");
  const [toast, setToast] = useState("");
  const [cityQ, setCityQ] = useState("");
  const [cities, setCities] = useState<
    { name: string; latitude: number; longitude: number; label: string }[]
  >([]);
  const [pushStatus, setPushStatus] = useState("未订阅");

  const [dailyTime, setDailyTime] = useState("21:30");
  const [weeklyWeekday, setWeeklyWeekday] = useState(7);
  const [weeklyTime, setWeeklyTime] = useState("20:00");
  const [monthlyDay, setMonthlyDay] = useState(1);
  const [monthlyTime, setMonthlyTime] = useState("20:00");

  useEffect(() => {
    if (!account) return;
    setRecoveryUrl(buildRecoveryUrl(account.token));
    setDailyTime(account.reminderDailyTime || "21:30");
    setWeeklyWeekday(account.reminderWeeklyRule?.weekday || 7);
    setWeeklyTime(account.reminderWeeklyRule?.time || "20:00");
    setMonthlyDay(account.reminderMonthlyRule?.day || 1);
    setMonthlyTime(account.reminderMonthlyRule?.time || "20:00");
  }, [account]);

  async function changeTheme(t: ThemeMode) {
    setTheme(t);
    await saveAccount({ theme: t });
  }

  async function saveReminders() {
    await saveAccount({
      reminderDailyTime: dailyTime,
      reminderWeeklyRule: { weekday: weeklyWeekday, time: weeklyTime },
      reminderMonthlyRule: { day: monthlyDay, time: monthlyTime },
    });
    setToast("提醒已保存");
    setTimeout(() => setToast(""), 2000);
  }

  async function subscribePush() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushStatus("当前浏览器不支持 Web Push");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setPushStatus("通知权限未授予");
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    const keyRes = await fetch("/api/push/subscribe");
    const { publicKey } = (await keyRes.json()) as { publicKey: string | null };
    if (!publicKey) {
      setPushStatus("未配置 VAPID 公钥");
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
    setPushStatus("已订阅推送");
  }

  function downloadIcs() {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Tracking Pal//CN",
      "CALSCALE:GREGORIAN",
      icsEvent("每日追踪提醒", dailyTime, "DAILY"),
      icsEvent("每周追踪提醒", weeklyTime, "WEEKLY", weeklyWeekday),
      icsEvent("每月追踪提醒", monthlyTime, "MONTHLY", undefined, monthlyDay),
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

  return (
    <div className="page-scroll safe-top" style={{ paddingBottom: 120 }}>
      <header className="cal-header">
        <Link href="/" className="pill-btn">
          ← 日历
        </Link>
        <button
          className="pill-btn"
          onClick={async () => {
            const ok = await syncNow();
            setToast(ok ? "同步完成" : "离线或未配置数据库，已保留本地");
            setTimeout(() => setToast(""), 2500);
            await refresh();
          }}
        >
          立即同步
        </button>
      </header>

      <div className="px-4 space-y-6">
        <div>
          <h1 className="page-title">设置</h1>
          <p className="page-sub">长期追踪宝 · Tracking Pal</p>
        </div>

        <section>
          <h2 className="section-title">主题</h2>
          <div className="flex gap-2">
            {(
              [
                ["system", "跟随系统"],
                ["light", "浅色"],
                ["dark", "深色"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                className={`chip ${theme === v ? "chip-on" : ""}`}
                onClick={() => void changeTheme(v)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="section-title">默认城市</h2>
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            当前：{account?.defaultCity || "未设置"}
            {account?.defaultLat != null
              ? ` (${account.defaultLat.toFixed(2)}, ${account.defaultLon?.toFixed(2)})`
              : ""}
          </p>
          <div className="flex gap-2 mb-2">
            <input
              className="field flex-1"
              placeholder="搜索城市"
              value={cityQ}
              onChange={(e) => setCityQ(e.target.value)}
            />
            <button
              className="pill-btn"
              onClick={async () => {
                const res = await fetch(`/api/weather?q=${encodeURIComponent(cityQ)}`);
                const data = (await res.json()) as { cities: typeof cities };
                setCities(data.cities || []);
              }}
            >
              搜索
            </button>
          </div>
          <div className="space-y-2 mb-2">
            {cities.map((c) => (
              <button
                key={`${c.latitude}-${c.longitude}`}
                className="pill-row w-full text-left"
                onClick={async () => {
                  await applyCitySelection(c);
                  await refresh();
                  setCities([]);
                  setToast("城市已更新");
                  setTimeout(() => setToast(""), 2000);
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
          <button className="text-sm text-[var(--accent)]" onClick={() => setCityPrompt(true)}>
            打开城市设置向导
          </button>
        </section>

        <section>
          <h2 className="section-title">分周期提醒</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-3">
            按时区 {account?.timezone || "本地"} 触发；PWA 推送需配置 VAPID，并可下载 .ics 兜底。
          </p>
          <label className="label">每日提醒时间</label>
          <input
            className="field mb-2"
            type="time"
            value={dailyTime}
            onChange={(e) => setDailyTime(e.target.value)}
          />
          <label className="label">每周提醒</label>
          <div className="flex gap-2 mb-2">
            <select
              className="field"
              value={weeklyWeekday}
              onChange={(e) => setWeeklyWeekday(Number(e.target.value))}
            >
              {["一", "二", "三", "四", "五", "六", "日"].map((d, i) => (
                <option key={d} value={i + 1}>
                  周{d}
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
          <label className="label">每月提醒</label>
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
              保存提醒
            </button>
            <button className="pill-btn" onClick={() => void subscribePush()}>
              开启推送
            </button>
            <button className="pill-btn" onClick={downloadIcs}>
              下载 .ics
            </button>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-2">{pushStatus}</p>
        </section>

        <section>
          <h2 className="section-title">永久账号与恢复</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-2">
            Token 仅保存在本机。恢复链接使用 URL #hash，不会进入服务器访问日志。
          </p>
          <div className="list-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
            <div className="text-xs break-all text-[var(--text-secondary)]">{recoveryUrl}</div>
            <div className="flex gap-2 mt-2">
              <button
                className="pill-btn flex-1 justify-center"
                onClick={async () => {
                  await navigator.clipboard.writeText(recoveryUrl);
                  setToast("恢复链接已复制");
                  setTimeout(() => setToast(""), 2000);
                }}
              >
                复制链接
              </button>
              <button
                className="pill-btn flex-1 justify-center"
                onClick={async () => {
                  if (!account) return;
                  await navigator.clipboard.writeText(account.token);
                  setToast("恢复码已复制");
                  setTimeout(() => setToast(""), 2000);
                }}
              >
                复制恢复码
              </button>
            </div>
          </div>
          <Link href="/recover" className="text-sm text-[var(--accent)] inline-block mt-2">
            打开恢复页 →
          </Link>
        </section>
      </div>

      {toast && <div className="toast">{toast}</div>}
      <FloatingNav />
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
