"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "@/components/common/AppProvider";
import { useI18n } from "@/components/common/I18nProvider";
import { todayStr } from "@/lib/utils/date";
import { cn } from "@/lib/utils/cn";

/** Calendar-only floating chrome. Not used on /items, /reports, /settings. */
export function FloatingNav() {
  const { account, setSelectedDate } = useApp();
  const { t } = useI18n();
  const pathname = usePathname();

  return (
    <div className="floating-nav safe-bottom">
      <button
        type="button"
        className="pill-btn floating-pill"
        onClick={() => setSelectedDate(todayStr(account?.timezone))}
      >
        {t("today")}
      </button>
      <div className="floating-pill flex items-center gap-0.5 px-1 py-0.5">
        <Link
          href="/items"
          className={cn("icon-btn", pathname.startsWith("/items") && "icon-btn-active")}
          aria-label={t("items")}
          title={t("items")}
        >
          <ItemsIcon />
        </Link>
        <Link
          href="/reports"
          className={cn("icon-btn", pathname.startsWith("/reports") && "icon-btn-active")}
          aria-label={t("reports")}
          title={t("reports")}
        >
          <InboxIcon />
        </Link>
        <Link
          href="/settings"
          className={cn("icon-btn", pathname.startsWith("/settings") && "icon-btn-active")}
          aria-label={t("settings")}
          title={t("settings")}
        >
          <GearIcon />
        </Link>
      </div>
    </div>
  );
}

function ItemsIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <rect x="3" y="4" width="18" height="18" rx="3" />
      <path d="M8 2v4M16 2v4M3 10h18" />
    </svg>
  );
}

function InboxIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M4 13h4l2 3h4l2-3h4v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5z" />
      <path d="M4 13l2.5-7.5A2 2 0 0 1 8.4 4h7.2a2 2 0 0 1 1.9 1.5L20 13" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}
