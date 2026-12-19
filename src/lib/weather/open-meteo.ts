import { weatherLabelFromCode } from "./labels";

export interface WeatherDayResult {
  weatherDate: string;
  weatherCode: number;
  weatherLabel: string;
  tempMin: number | null;
  tempMax: number | null;
  tempAvg: number | null;
  humidityAvg: number | null;
}

export interface GeoCity {
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  label: string;
}

export async function searchCities(query: string): Promise<GeoCity[]> {
  const q = query.trim();
  if (!q) return [];
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", q);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", "zh");
  url.searchParams.set("format", "json");
  const res = await fetch(url.toString(), { next: { revalidate: 3600 } });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      admin1?: string;
      latitude: number;
      longitude: number;
    }>;
  };
  return (data.results || []).map((r) => ({
    name: r.name,
    country: r.country || "",
    admin1: r.admin1,
    latitude: r.latitude,
    longitude: r.longitude,
    label: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
  }));
}

export async function reverseGeocode(lat: number, lon: number): Promise<GeoCity | null> {
  // Open-Meteo has no reverse geocode; use BigDataCloud free endpoint
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=zh`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
    };
    const name = data.city || data.locality || data.principalSubdivision || "Current location";
    return {
      name,
      country: data.countryName || "",
      admin1: data.principalSubdivision,
      latitude: lat,
      longitude: lon,
      label: [name, data.principalSubdivision, data.countryName].filter(Boolean).join(", "),
    };
  } catch {
    return {
      name: "Current location",
      country: "",
      latitude: lat,
      longitude: lon,
      label: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    };
  }
}

export async function fetchWeatherRange(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string,
): Promise<WeatherDayResult[]> {
  const today = new Date().toISOString().slice(0, 10);
  const results: WeatherDayResult[] = [];

  // Split archive vs forecast if needed
  const archiveEnd = endDate < today ? endDate : today;
  const forecastStart = startDate > today ? startDate : today;

  if (startDate <= archiveEnd) {
    const archive = await fetchOpenMeteo(
      "https://archive-api.open-meteo.com/v1/archive",
      lat,
      lon,
      startDate,
      archiveEnd,
    );
    results.push(...archive);
  }

  if (forecastStart <= endDate) {
    const forecast = await fetchOpenMeteo(
      "https://api.open-meteo.com/v1/forecast",
      lat,
      lon,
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
