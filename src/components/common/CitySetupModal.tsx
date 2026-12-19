"use client";

import { useState } from "react";
import { useApp } from "./AppProvider";
import { applyCitySelection } from "@/lib/local/weather-cache";

interface CityResult {
  name: string;
  latitude: number;
  longitude: number;
  label: string;
}

export function CitySetupModal() {
  const { cityPrompt, setCityPrompt, refresh, requestGeolocation } = useApp();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<CityResult[]>([]);
  const [loading, setLoading] = useState(false);

  if (!cityPrompt) return null;

  async function search() {
    setLoading(true);
    try {
      const res = await fetch(`/api/weather?q=${encodeURIComponent(q)}`);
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
    <div className="modal-backdrop">
      <div className="sheet">
        <h2 className="text-lg font-semibold mb-1">设置默认城市</h2>
        <p className="text-sm text-[var(--text-secondary)] mb-4">
          用于自动记录每日天气、温度与湿度。也可稍后在设置中修改。
        </p>
        <div className="flex gap-2 mb-3">
          <input
            className="field flex-1"
            placeholder="搜索城市，如 Sydney / 上海"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void search()}
          />
          <button className="pill-btn pill-accent" onClick={() => void search()} disabled={loading}>
            {loading ? "…" : "搜索"}
          </button>
        </div>
        <ul className="space-y-2 max-h-48 overflow-auto mb-4">
          {results.map((c) => (
            <li key={`${c.latitude}-${c.longitude}`}>
              <button className="w-full text-left pill-row" onClick={() => void pick(c)}>
                {c.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <button className="pill-btn flex-1" onClick={() => void requestGeolocation()}>
            使用定位
          </button>
          <button className="pill-btn flex-1" onClick={() => setCityPrompt(false)}>
            稍后再说
          </button>
        </div>
      </div>
    </div>
  );
}
