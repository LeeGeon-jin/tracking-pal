/**
 * Suburb / town / postcode geocoding via Nominatim (+ BigDataCloud / Open-Meteo fallbacks).
 * Coordinates are stored at full GPS precision; weather queries round to 4 decimals.
 */

export interface GeoCity {
  /** Concise label for calendar chip, e.g. "Parramatta" or "Parramatta, NSW" */
  name: string;
  country: string;
  admin1?: string;
  postcode?: string;
  latitude: number;
  longitude: number;
  /** Picker label: "Suburb/Town · State/City, Country (Postcode)" */
  label: string;
}

const NOMINATIM_UA = "TrackingPal/1.0 (https://github.com/LeeGeon-jin/tracking-pal; weather location)";

/** Round to 4 decimal places (~11 m) for Open-Meteo grid queries. */
export function roundCoord(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/** Map app locale → Nominatim Accept-Language / BigDataCloud localityLanguage. */
export function localeToAcceptLanguage(locale?: string | null): string {
  if (!locale) return "en";
  const map: Record<string, string> = {
    zh: "zh-CN,zh;q=0.9,en;q=0.5",
    "zh-TW": "zh-TW,zh;q=0.9,en;q=0.5",
    fil: "fil,tl;q=0.9,en;q=0.5",
  };
  if (map[locale]) return map[locale];
  return `${locale},en;q=0.5`;
}

/** Map app locale → Open-Meteo Geocoding `language` (ISO 639-1). */
export function localeToOpenMeteoLang(locale?: string | null): string {
  if (!locale) return "en";
  if (locale === "zh-TW") return "zh";
  if (locale === "fil") return "en";
  return locale.split("-")[0] || "en";
}

/** BigDataCloud `localityLanguage` prefers a short language code. */
function localeToBigDataCloudLang(locale?: string | null): string {
  if (!locale) return "en";
  if (locale === "zh-TW") return "zh";
  if (locale === "fil") return "en";
  return locale.split("-")[0] || "en";
}

type NominatimAddress = {
  suburb?: string;
  town?: string;
  village?: string;
  city_district?: string;
  neighbourhood?: string;
  neighborhood?: string;
  municipality?: string;
  hamlet?: string;
  quarter?: string;
  city?: string;
  county?: string;
  state?: string;
  state_district?: string;
  region?: string;
  country?: string;
  postcode?: string;
  [key: string]: string | undefined;
};

type NominatimResult = {
  lat: string;
  lon: string;
  display_name?: string;
  name?: string;
  address?: NominatimAddress;
};

function pickLocalName(address: NominatimAddress | undefined, fallback?: string): string {
  if (!address) return fallback || "";
  return (
    address.suburb ||
    address.town ||
    address.village ||
    address.city_district ||
    address.neighbourhood ||
    address.neighborhood ||
    address.municipality ||
    address.hamlet ||
    address.quarter ||
    address.borough ||
    address.city ||
    address.county ||
    fallback ||
    ""
  );
}

function pickAdmin(address: NominatimAddress | undefined): string | undefined {
  if (!address) return undefined;
  return address.state || address.state_district || address.region || undefined;
}

const AU_STATE_ABBR: Record<string, string> = {
  "New South Wales": "NSW",
  Victoria: "VIC",
  Queensland: "QLD",
  "South Australia": "SA",
  "Western Australia": "WA",
  Tasmania: "TAS",
  "Northern Territory": "NT",
  "Australian Capital Territory": "ACT",
};

function shortenAdmin(admin1?: string): string | undefined {
  if (!admin1) return undefined;
  return AU_STATE_ABBR[admin1] || (admin1.length <= 12 ? admin1 : undefined);
}

function buildConciseName(local: string, admin1?: string): string {
  if (!local) return shortenAdmin(admin1) || admin1 || "";
  // Calendar chip: "Parramatta" or "Parramatta, NSW"
  const short = shortenAdmin(admin1);
  if (short && !local.includes(short) && !local.includes(admin1 || "")) {
    return `${local}, ${short}`;
  }
  return local;
}

function buildPickerLabel(
  local: string,
  admin1: string | undefined,
  country: string,
  postcode: string | undefined,
  cityFallback?: string,
): string {
  const regionParts = [admin1, cityFallback && cityFallback !== local ? cityFallback : null, country]
    .filter(Boolean)
    .join(", ");
  // Prefer "Suburb · State, Country (Postcode)" when we have a distinct local name
  const head = local || cityFallback || country || "Location";
  let label = regionParts ? `${head} · ${regionParts}` : head;
  // Avoid duplicating city in "Parramatta · NSW, Parramatta, Australia"
  if (cityFallback && admin1 && cityFallback !== local) {
    label = `${head} · ${[admin1, country].filter(Boolean).join(", ")}`;
  }
  if (postcode) label += ` (${postcode})`;
  return label;
}

function fromNominatim(r: NominatimResult, fallbackLat?: number, fallbackLon?: number): GeoCity | null {
  const lat = Number(r.lat);
  const lon = Number(r.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const address = r.address;
  const local = pickLocalName(address, r.name);
  if (!local && !r.display_name) return null;
  const admin1 = pickAdmin(address);
  const country = address?.country || "";
  const postcode = address?.postcode;
  const cityFallback = address?.city;
  const nameSource = local || r.name || r.display_name?.split(",")[0]?.trim() || "Location";
  const name = buildConciseName(nameSource, admin1);
  return {
    name,
    country,
    admin1,
    postcode,
    latitude: fallbackLat ?? lat,
    longitude: fallbackLon ?? lon,
    label: buildPickerLabel(nameSource, admin1, country, postcode, cityFallback),
  };
}

async function nominatimFetch(url: string, locale?: string | null): Promise<Response> {
  return fetch(url, {
    headers: {
      "User-Agent": NOMINATIM_UA,
      Accept: "application/json",
      "Accept-Language": localeToAcceptLanguage(locale),
    },
    // Nominatim asks not to cache aggressively; short revalidate is fine for place names
    next: { revalidate: 86400 },
  });
}

async function searchNominatim(query: string, locale?: string | null): Promise<GeoCity[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "8");

  const res = await nominatimFetch(url.toString(), locale);
  if (!res.ok) throw new Error(`Nominatim search ${res.status}`);
  const data = (await res.json()) as NominatimResult[];
  if (!Array.isArray(data)) return [];
  const out: GeoCity[] = [];
  for (const r of data) {
    const city = fromNominatim(r);
    if (city) out.push(city);
  }
  return out;
}

/** Structured postcode search (AU first). Refines coarse metro-only labels via reverse geocode. */
async function searchByPostcode(
  postal: string,
  locale?: string | null,
): Promise<GeoCity[]> {
  const out: GeoCity[] = [];
  for (const countries of ["au", "nz,gb,us,ca,ie,sg,jp,kr,cn,de,fr"]) {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("postalcode", postal);
    url.searchParams.set("countrycodes", countries);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "8");
    const res = await nominatimFetch(url.toString(), locale);
    if (!res.ok) continue;
    const rows = (await res.json()) as NominatimResult[];
    if (!Array.isArray(rows) || !rows.length) continue;
    for (const r of rows) {
      let city = fromNominatim(r);
      if (!city) continue;
      if (!hasFineLocality(r.address)) {
        try {
          const refined = await reverseGeocode(city.latitude, city.longitude, locale);
          if (refined?.name) {
            const baseLabel = refined.label.replace(/\s*\([^)]*\)\s*$/, "").trim();
            city = {
              ...city,
              name: refined.name,
              label: refined.label.includes(postal)
                ? refined.label
                : `${baseLabel} (${postal})`,
              postcode: city.postcode || postal,
            };
          }
        } catch {
          // keep original postcode label
        }
      }
      out.push(city);
    }
    if (out.length >= 8) break;
  }
  return out.slice(0, 8);
}

function hasFineLocality(address: NominatimAddress | undefined): boolean {
  if (!address) return false;
  return Boolean(
    address.suburb ||
      address.town ||
      address.village ||
      address.city_district ||
      address.neighbourhood ||
      address.neighborhood ||
      address.municipality ||
      address.hamlet ||
      address.quarter,
  );
}

async function reverseNominatim(
  lat: number,
  lon: number,
  locale?: string | null,
): Promise<GeoCity | null> {
  // zoom=14 ≈ suburb/town; zoom=16 often returns only the metro city (e.g. Sydney)
  for (const zoom of ["14", "18"]) {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lon));
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("zoom", zoom);

    const res = await nominatimFetch(url.toString(), locale);
    if (!res.ok) throw new Error(`Nominatim reverse ${res.status}`);
    const data = (await res.json()) as NominatimResult & { error?: string };
    if (data.error) throw new Error(data.error);
    if (hasFineLocality(data.address) || zoom === "18") {
      return fromNominatim(data, lat, lon);
    }
  }
  return null;
}

async function reverseBigDataCloud(
  lat: number,
  lon: number,
  locale?: string | null,
): Promise<GeoCity | null> {
  const lang = localeToBigDataCloudLang(locale);
  const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=${encodeURIComponent(lang)}`;
  const res = await fetch(url, { next: { revalidate: 86400 } });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    city?: string;
    locality?: string;
    principalSubdivision?: string;
    principalSubdivisionCode?: string;
    countryName?: string;
    postcode?: string;
    localityInfo?: {
      administrative?: Array<{ name?: string; description?: string; order?: number }>;
    };
  };
  // Prefer locality (suburb/town) over coarser city — never store metro-only "Sydney" when locality exists
  const local =
    data.locality ||
    data.city ||
    data.principalSubdivision ||
    "";
  if (!local) return null;
  const admin1 = data.principalSubdivision;
  const country = data.countryName || "";
  const postcode = data.postcode;
  // Concise chip: suburb alone when distinct from metro city; else suburb + state
  const concise =
    data.locality && data.city && data.locality !== data.city
      ? buildConciseName(data.locality, admin1)
      : buildConciseName(local, admin1);
  return {
    name: concise,
    country,
    admin1,
    postcode,
    latitude: lat,
    longitude: lon,
    label: buildPickerLabel(
      data.locality || local,
      admin1,
      country,
      postcode,
      data.city,
    ),
  };
}

async function searchOpenMeteo(query: string, locale?: string | null): Promise<GeoCity[]> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", query);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", localeToOpenMeteoLang(locale));
  url.searchParams.set("format", "json");
  const res = await fetch(url.toString(), { next: { revalidate: 3600 } });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      admin1?: string;
      admin2?: string;
      latitude: number;
      longitude: number;
      postcodes?: string[];
    }>;
  };
  return (data.results || []).map((r) => {
    const postcode = r.postcodes?.[0];
    const local = r.name;
    const admin1 = r.admin1;
    const country = r.country || "";
    return {
      name: buildConciseName(local, admin1),
      country,
      admin1,
      postcode,
      latitude: r.latitude,
      longitude: r.longitude,
      label: buildPickerLabel(local, admin1 || r.admin2, country, postcode),
    };
  });
}

function dedupeCities(cities: GeoCity[]): GeoCity[] {
  const seen = new Set<string>();
  const out: GeoCity[] = [];
  for (const c of cities) {
    const key = `${roundCoord(c.latitude)},${roundCoord(c.longitude)}:${c.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out.slice(0, 8);
}

/**
 * Search suburb / town / neighborhood / city / postcode.
 * Tries Nominatim first, merges Open-Meteo results (or falls back if Nominatim fails).
 */
export async function searchCities(
  query: string,
  locale?: string | null,
): Promise<GeoCity[]> {
  const q = query.trim();
  if (!q) return [];

  let nominatim: GeoCity[] = [];
  let nominatimOk = false;
  try {
    const digitsOnly = /^\d{3,10}(-\d+)?$/.test(q.replace(/\s/g, ""));
    if (digitsOnly) {
      nominatim = await searchByPostcode(q.replace(/\s/g, ""), locale);
      if (!nominatim.length) {
        nominatim = await searchNominatim(`${q.replace(/\s/g, "")} Australia`, locale);
      }
    } else {
      nominatim = await searchNominatim(q, locale);
    }
    nominatimOk = true;
  } catch {
    nominatimOk = false;
  }

  const digitsOnly = /^\d{3,10}(-\d+)?$/.test(q.replace(/\s/g, ""));
  // Open-Meteo postcode search is noisy internationally — skip when Nominatim already resolved a postcode
  let openMeteo: GeoCity[] = [];
  if (!(digitsOnly && nominatimOk && nominatim.length)) {
    try {
      openMeteo = await searchOpenMeteo(q, locale);
    } catch {
      openMeteo = [];
    }
  }

  if (nominatimOk && nominatim.length) {
    return dedupeCities([...nominatim, ...openMeteo]);
  }
  if (openMeteo.length) return dedupeCities(openMeteo);
  return nominatim;
}

/**
 * Reverse-geocode exact GPS to the most specific suburb/town name.
 * Nominatim → BigDataCloud → coordinate fallback. Preserves exact lat/lon.
 */
export async function reverseGeocode(
  lat: number,
  lon: number,
  locale?: string | null,
): Promise<GeoCity | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  let nominatimCity: GeoCity | null = null;
  try {
    nominatimCity = await reverseNominatim(lat, lon, locale);
  } catch {
    nominatimCity = null;
  }

  let bdcCity: GeoCity | null = null;
  try {
    bdcCity = await reverseBigDataCloud(lat, lon, locale);
  } catch {
    bdcCity = null;
  }

  // Prefer Nominatim when it resolved a fine locality; otherwise BigDataCloud locality
  const pick = nominatimCity || bdcCity;
  if (pick) {
    // If Nominatim only gave a metro city but BDC has a suburb, prefer BDC name
    if (
      nominatimCity &&
      bdcCity &&
      bdcCity.name &&
      nominatimCity.name !== bdcCity.name &&
      // BDC locality is often more specific for AU suburbs
      !nominatimCity.label.toLowerCase().includes(
        (bdcCity.name.split(",")[0] || "").toLowerCase(),
      )
    ) {
      return {
        ...bdcCity,
        // Keep Nominatim country/admin wording when locale-matched, but suburb from BDC
        name: bdcCity.name,
        label: bdcCity.label,
        latitude: lat,
        longitude: lon,
        postcode: bdcCity.postcode || nominatimCity.postcode,
      };
    }
    return { ...pick, latitude: lat, longitude: lon };
  }

  return {
    name: `${roundCoord(lat)}, ${roundCoord(lon)}`,
    country: "",
    latitude: lat,
    longitude: lon,
    label: `${roundCoord(lat)}, ${roundCoord(lon)}`,
  };
}
