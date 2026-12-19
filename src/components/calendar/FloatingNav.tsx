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
  // Lucide "Settings" — continuous toothed cog + hub (not a sun/rays glyph).
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
