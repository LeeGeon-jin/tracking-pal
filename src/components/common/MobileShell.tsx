"use client";

import { ThemeProvider } from "./ThemeProvider";
import { AppProvider } from "./AppProvider";
import { CitySetupModal } from "./CitySetupModal";

export function MobileShell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <AppProvider>
        <div className="app-frame">
          <div className="phone-shell">
            {children}
            <CitySetupModal />
          </div>
        </div>
      </AppProvider>
    </ThemeProvider>
  );
}
