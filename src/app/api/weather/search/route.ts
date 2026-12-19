import { jsonError } from "@/lib/api/auth";
import { searchCities } from "@/lib/weather/geocode";

export const runtime = "nodejs";

/**
 * GET /api/weather/search?q=Parramatta&locale=en
 * Suburb / town / neighborhood / city / postcode search (Nominatim + Open-Meteo).
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q");
  if (q == null || !q.trim()) {
    return jsonError("Provide q", 400);
  }
  const locale = searchParams.get("locale") || undefined;
  const cities = await searchCities(q, locale);
  return Response.json({ cities });
}
