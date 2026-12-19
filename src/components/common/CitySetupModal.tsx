"use client";

import { useState } from "react";
import { useApp } from "./AppProvider";
import { useI18n } from "./I18nProvider";
import { applyCitySelection } from "@/lib/local/weather-cache";

interface CityResult {
  name: string;
  latitude: number;
  longitude: number;
  label: string;
  postcode?: string;
}

export function CitySetupModal() {
  const { cityPrompt, setCityPrompt, refresh, requestGeolocation } = useApp();
  const { t, locale } = useI18n();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<CityResult[]>([]);
  const [loading, setLoading] = useState(false);

  if (!cityPrompt) return null;

  async function search() {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/weather/search?q=${encodeURIComponent(q)}&locale=${encodeURIComponent(locale)}`,
      );
      const data = (await res.json()) as { cities: CityResult[] };
      setResults(data.cities || []);
    } finally {
      setLoading(false);
    }
  }

  async function pick(city: CityResult) {
    await applyCitySelection(city);
    setCityPrompt(false);
    await refresh();
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={() => setCityPrompt(false)}
    >
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t("city_setup_title")}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold mb-1">{t("city_setup_title")}</h2>
        <p className="text-sm text-[var(--text-secondary)] mb-4">{t("city_setup_desc")}</p>
        <div className="flex gap-2 mb-3">
          <input
            className="field flex-1"
            placeholder={t("search_city_ph")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void search()}
          />
          <button
            type="button"
            className="pill-btn pill-accent"
            onClick={() => void search()}
            disabled={loading}
          >
            {loading ? "…" : t("search")}
          </button>
        </div>
        <ul className="space-y-2 max-h-48 overflow-auto mb-4">
          {results.map((c) => (
            <li key={`${c.latitude}-${c.longitude}-${c.label}`}>
              <button
                type="button"
                className="w-full text-left pill-row"
                onClick={() => void pick(c)}
              >
                {c.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <button
            type="button"
            className="pill-btn flex-1"
            onClick={() => void requestGeolocation()}
          >
            {t("use_location")}
          </button>
          <button type="button" className="pill-btn flex-1" onClick={() => setCityPrompt(false)}>
            {t("later")}
          </button>
        </div>
      </div>
    </div>
  );
}
