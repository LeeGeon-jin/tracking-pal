import { weatherLabelFromCode } from "./labels";
import { roundCoord } from "./geocode";

export type { GeoCity } from "./geocode";
export { searchCities, reverseGeocode, roundCoord } from "./geocode";

export interface WeatherDayResult {
  weatherDate: string;
  weatherCode: number;
  weatherLabel: string;
  tempMin: number | null;
  tempMax: number | null;
  tempAvg: number | null;
  humidityAvg: number | null;
}

export async function fetchWeatherRange(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string,
): Promise<WeatherDayResult[]> {
  // Open-Meteo uses ~1–2 km grids; 4 decimals (~11 m) is precise enough and stable for caching.
  const qLat = roundCoord(lat);
  const qLon = roundCoord(lon);
  const today = new Date().toISOString().slice(0, 10);
  const results: WeatherDayResult[] = [];

  // Split archive vs forecast if needed
  const archiveEnd = endDate < today ? endDate : today;
  const forecastStart = startDate > today ? startDate : today;

  if (startDate <= archiveEnd) {
    const archive = await fetchOpenMeteo(
      "https://archive-api.open-meteo.com/v1/archive",
      qLat,
      qLon,
      startDate,
      archiveEnd,
    );
    results.push(...archive);
  }

  if (forecastStart <= endDate) {
    const forecast = await fetchOpenMeteo(
      "https://api.open-meteo.com/v1/forecast",
      qLat,
      qLon,
      forecastStart,
      endDate,
    );
    // Prefer forecast for overlapping today
    const map = new Map(results.map((r) => [r.weatherDate, r]));
    for (const f of forecast) map.set(f.weatherDate, f);
    return Array.from(map.values()).sort((a, b) =>
      a.weatherDate.localeCompare(b.weatherDate),
    );
  }

  return results.sort((a, b) => a.weatherDate.localeCompare(b.weatherDate));
}

async function fetchOpenMeteo(
  base: string,
  lat: number,
  lon: number,
  startDate: string,
  endDate: string,
): Promise<WeatherDayResult[]> {
  const url = new URL(base);
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("start_date", startDate);
  url.searchParams.set("end_date", endDate);
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,temperature_2m_mean,relative_humidity_2m_mean",
  );
  url.searchParams.set("timezone", "auto");

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Open-Meteo request failed: ${res.status}`);
  }
  const data = (await res.json()) as {
    daily?: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: (number | null)[];
      temperature_2m_min: (number | null)[];
      temperature_2m_mean: (number | null)[];
      relative_humidity_2m_mean: (number | null)[];
    };
  };
  const daily = data.daily;
  if (!daily?.time?.length) return [];

  return daily.time.map((date, i) => {
    const code = daily.weather_code[i] ?? 0;
    return {
      weatherDate: date,
      weatherCode: code,
      weatherLabel: weatherLabelFromCode(code),
      tempMin: daily.temperature_2m_min[i] ?? null,
      tempMax: daily.temperature_2m_max[i] ?? null,
      tempAvg: daily.temperature_2m_mean[i] ?? null,
      humidityAvg: daily.relative_humidity_2m_mean[i] ?? null,
    };
  });
}
