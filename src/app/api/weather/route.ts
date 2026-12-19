import { and, eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { getDb, hasDatabaseUrl } from "@/lib/db";
import { dailyWeather } from "@/lib/db/schema";
import { resolveAccountFromRequest, jsonError } from "@/lib/api/auth";
import { fetchWeatherRange } from "@/lib/weather/open-meteo";
import { reverseGeocode, searchCities, roundCoord } from "@/lib/weather/geocode";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const locale = searchParams.get("locale") || undefined;
  const q = searchParams.get("q");
  if (q != null) {
    const cities = await searchCities(q, locale);
    return Response.json({ cities });
  }
  const lat = Number(searchParams.get("lat"));
  const lon = Number(searchParams.get("lon"));
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    const city = await reverseGeocode(lat, lon, locale);
    return Response.json({ city });
  }
  return jsonError("Provide q or lat/lon", 400);
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    lat: number;
    lon: number;
    city?: string | null;
    startDate: string;
    endDate: string;
    accountId?: string;
  };

  if (!Number.isFinite(body.lat) || !Number.isFinite(body.lon) || !body.startDate || !body.endDate) {
    return jsonError("lat, lon, startDate, endDate required", 400);
  }

  // Exact GPS stored client-side; query Open-Meteo at 4-decimal precision
  const lat = roundCoord(body.lat);
  const lon = roundCoord(body.lon);
  const days = await fetchWeatherRange(lat, lon, body.startDate, body.endDate);
  const cityName = body.city || "Current location";
  const now = new Date().toISOString();

  const weather = days.map((d) => ({
    id: uuidv4(),
    accountId: body.accountId || "local",
    weatherDate: d.weatherDate,
    city: cityName,
    weatherCode: d.weatherCode,
    weatherLabel: d.weatherLabel,
    tempMin: d.tempMin,
    tempMax: d.tempMax,
    tempAvg: d.tempAvg,
    humidityAvg: d.humidityAvg,
    fetchedAt: now,
  }));

  if (hasDatabaseUrl()) {
    const account = await resolveAccountFromRequest(req);
    if (account) {
      const db = getDb();
      for (const w of weather) {
        const existing = await db
          .select()
          .from(dailyWeather)
          .where(
            and(
              eq(dailyWeather.accountId, account.id),
              eq(dailyWeather.weatherDate, w.weatherDate),
            ),
          )
          .limit(1);
        if (existing[0]) {
          await db
            .update(dailyWeather)
            .set({
              city: w.city,
              weatherCode: w.weatherCode,
              weatherLabel: w.weatherLabel,
              tempMin: w.tempMin,
              tempMax: w.tempMax,
              tempAvg: w.tempAvg,
              humidityAvg: w.humidityAvg,
              fetchedAt: new Date(),
            })
            .where(eq(dailyWeather.id, existing[0].id));
          w.id = existing[0].id;
          w.accountId = account.id;
        } else {
          const inserted = await db
            .insert(dailyWeather)
            .values({
              accountId: account.id,
              weatherDate: w.weatherDate,
              city: w.city,
              weatherCode: w.weatherCode,
              weatherLabel: w.weatherLabel,
              tempMin: w.tempMin,
              tempMax: w.tempMax,
              tempAvg: w.tempAvg,
              humidityAvg: w.humidityAvg,
              fetchedAt: new Date(),
            })
            .returning();
          w.id = inserted[0].id;
          w.accountId = account.id;
        }
      }
    }
  }

  return Response.json({ weather });
}
