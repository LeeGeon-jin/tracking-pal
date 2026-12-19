"use client";

import { useCallback, useEffect, useState } from "react";
import { ThemeProvider } from "./ThemeProvider";
import { AppProvider } from "./AppProvider";
import { I18nProvider } from "./I18nProvider";
import { CitySetupModal } from "./CitySetupModal";
import { ensureLocalAccount, updateLocalAccount } from "@/lib/local/account";
import type { AppLocale } from "@/lib/i18n/locales";

function ShellInner({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <div className="app-frame">
        <div className="phone-shell">
          <div className="phone-shell-body">{children}</div>
          <CitySetupModal />
        </div>
      </div>
    </AppProvider>
  );
}

export function MobileShell({ children }: { children: React.ReactNode }) {
  const [accountLocale, setAccountLocale] = useState<AppLocale | null>(null);

  useEffect(() => {
    void ensureLocalAccount().then((a) => setAccountLocale(a.locale));
  }, []);

  const onLocaleChange = useCallback(async (locale: AppLocale) => {
    await updateLocalAccount({ locale });
    setAccountLocale(locale);
  }, []);

  return (
    <ThemeProvider>
      <I18nProvider initialLocale={accountLocale} onLocaleChange={onLocaleChange}>
        <ShellInner>{children}</ShellInner>
      </I18nProvider>
    </ThemeProvider>
  );
}
