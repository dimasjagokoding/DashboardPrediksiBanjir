import type {
  EnvironmentalBundle,
  HourlyRainPoint,
  MonitoringLocation,
} from "./types";

const OPEN_METEO_WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
const OPEN_METEO_ELEVATION_URL = "https://api.open-meteo.com/v1/elevation";
const OPEN_METEO_FLOOD_URL = "https://flood-api.open-meteo.com/v1/flood";
const STORMGLASS_TIDE_URL = "https://api.stormglass.io/v2/tide/extremes/point";

const FETCH_TIMEOUT_MS = 12_000;
const CACHE_TTL_MS = 180_000;

let cachedBundle: { data: EnvironmentalBundle; expiresAt: number } | null = null;

function getJakartaIsoNow(): { iso: string; hourPrefix: string } {
  const now = new Date();
  const jakarta = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const year = jakarta.getUTCFullYear();
  const month = String(jakarta.getUTCMonth() + 1).padStart(2, "0");
  const day = String(jakarta.getUTCDate()).padStart(2, "0");
  const hour = String(jakarta.getUTCHours()).padStart(2, "0");
  const minute = String(jakarta.getUTCMinutes()).padStart(2, "0");
  const second = String(jakarta.getUTCSeconds()).padStart(2, "0");
  return {
    iso: `${year}-${month}-${day}T${hour}:${minute}:${second}+07:00`,
    hourPrefix: `${year}-${month}-${day}T${hour}:00`,
  };
}

function normalizeBatch<T>(payload: T | T[]): T[] {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") return [payload];
  return [];
}

function sliceNext12Hours(
  hourly: { time?: string[]; precipitation?: Array<number | null>; rain?: Array<number | null> } | undefined,
  hourPrefix: string
): HourlyRainPoint[] {
  const times = hourly?.time ?? [];
  const precip = hourly?.precipitation ?? [];
  const rain = hourly?.rain ?? [];
  if (times.length === 0) return [];

  let startIndex = 0;
  for (let i = 0; i < times.length; i++) {
    if (times[i] >= hourPrefix) {
      startIndex = i;
      break;
    }
  }

  const out: HourlyRainPoint[] = [];
  const end = Math.min(startIndex + 12, times.length);
  for (let i = startIndex; i < end; i++) {
    const pVal = Number(precip[i] ?? 0);
    const rVal = Number(rain[i] ?? 0);
    out.push({
      time: times[i],
      precipitation_mm: Math.round(pVal * 100) / 100,
      rain_mm: Math.round(rVal * 100) / 100,
      effective_rain_mm: Math.round(Math.max(pVal, rVal) * 100) / 100,
    });
  }
  return out;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  headers?: Record<string, string>
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchOpenMeteoWeather(
  locations: MonitoringLocation[],
  hourPrefix: string
): Promise<{ data: HourlyRainPoint[][]; live: boolean }> {
  const lats = locations.map((l) => l.latitude).join(",");
  const lons = locations.map((l) => l.longitude).join(",");
  const url = `${OPEN_METEO_WEATHER_URL}?latitude=${lats}&longitude=${lons}&hourly=precipitation,rain&timezone=Asia%2FJakarta&forecast_days=2`;

  try {
    const payload = await fetchJsonWithTimeout<
      | { hourly?: { time?: string[]; precipitation?: Array<number | null>; rain?: Array<number | null> } }
      | Array<{ hourly?: { time?: string[]; precipitation?: Array<number | null>; rain?: Array<number | null> } }>
    >(url);
    const items = normalizeBatch(payload);
    const data = locations.map((_, idx) =>
      sliceNext12Hours(items[idx]?.hourly, hourPrefix)
    );
    return { data, live: true };
  } catch {
    return { data: locations.map(() => []), live: false };
  }
}

async function fetchOpenMeteoElevation(
  locations: MonitoringLocation[]
): Promise<{ data: number[]; live: boolean }> {
  const lats = locations.map((l) => l.latitude).join(",");
  const lons = locations.map((l) => l.longitude).join(",");
  const url = `${OPEN_METEO_ELEVATION_URL}?latitude=${lats}&longitude=${lons}`;

  try {
    const payload = await fetchJsonWithTimeout<{ elevation?: Array<number | null> }>(url);
    const raw = payload.elevation ?? [];
    const data = locations.map((loc, idx) => {
      const value = raw[idx];
      return typeof value === "number" && Number.isFinite(value)
        ? Math.round(value * 10) / 10
        : loc.fallback_elevation_m;
    });
    return { data, live: true };
  } catch {
    return {
      data: locations.map((loc) => loc.fallback_elevation_m),
      live: false,
    };
  }
}

async function fetchOpenMeteoFlood(
  locations: MonitoringLocation[]
): Promise<{ data: Array<number | null>; live: boolean }> {
  const lats = locations.map((l) => l.latitude).join(",");
  const lons = locations.map((l) => l.longitude).join(",");
  const url = `${OPEN_METEO_FLOOD_URL}?latitude=${lats}&longitude=${lons}&daily=river_discharge&forecast_days=3`;

  try {
    const payload = await fetchJsonWithTimeout<
      | { daily?: { river_discharge?: Array<number | null> } }
      | Array<{ daily?: { river_discharge?: Array<number | null> } }>
    >(url);
    const items = normalizeBatch(payload);
    const data = locations.map((_, idx) => {
      const vals = (items[idx]?.daily?.river_discharge ?? []).filter(
        (v): v is number => typeof v === "number" && Number.isFinite(v)
      );
      if (vals.length === 0) return null;
      return Math.round(Math.max(...vals) * 100) / 100;
    });
    return { data, live: true };
  } catch {
    return { data: locations.map(() => null), live: false };
  }
}

function isKeyConfigured(name: string, placeholder: string): boolean {
  const val = (process.env[name] ?? "").trim();
  return Boolean(val) && val !== placeholder;
}

export async function fetchOptionalStormglassTide(): Promise<{
  is_high_tide: boolean;
  hours_until_low_tide: number;
  source: string;
} | null> {
  if (!isKeyConfigured("STORMGLASS_API_KEY", "your_stormglass_key_here")) {
    return null;
  }
  const apiKey = process.env.STORMGLASS_API_KEY!.trim();
  const now = new Date();
  const end = new Date(now.getTime() + 12 * 60 * 60 * 1000);
  const url = `${STORMGLASS_TIDE_URL}?lat=-7.2&lng=112.73&start=${encodeURIComponent(now.toISOString())}&end=${encodeURIComponent(end.toISOString())}`;

  try {
    const payload = await fetchJsonWithTimeout<{
      data?: Array<{ time: string; type: string }>;
    }>(url, { Authorization: apiKey });
    const nextEvent = payload.data?.[0];
    if (!nextEvent) return null;

    const eventTime = new Date(nextEvent.time);
    const hoursUntil = Math.max(
      0,
      Math.round(((eventTime.getTime() - now.getTime()) / 3_600_000) * 10) / 10
    );
    const isHigh = nextEvent.type === "low";
    return {
      is_high_tide: isHigh,
      hours_until_low_tide: isHigh ? hoursUntil : 0,
      source: "stormglass",
    };
  } catch {
    return null;
  }
}

export async function fetchEnvironmentalBundle(
  locations: MonitoringLocation[],
  forceRefresh = false
): Promise<EnvironmentalBundle> {
  if (!forceRefresh && cachedBundle && Date.now() < cachedBundle.expiresAt) {
    return cachedBundle.data;
  }

  const { iso, hourPrefix } = getJakartaIsoNow();
  const [weather, elevation, flood] = await Promise.all([
    fetchOpenMeteoWeather(locations, hourPrefix),
    fetchOpenMeteoElevation(locations),
    fetchOpenMeteoFlood(locations),
  ]);

  const bundle: EnvironmentalBundle = {
    fetched_at: iso,
    weather_series: weather.data,
    elevations: elevation.data,
    discharges: flood.data,
    sources: {
      open_meteo_weather: weather.live ? "live" : "fallback",
      open_meteo_elevation: elevation.live ? "live" : "fallback",
      open_meteo_flood: flood.live ? "live" : "unavailable",
      stormglass_configured: isKeyConfigured(
        "STORMGLASS_API_KEY",
        "your_stormglass_key_here"
      ),
      openweather_configured: isKeyConfigured(
        "OPENWEATHER_API_KEY",
        "your_openweather_key_here"
      ),
      bmkg_configured: isKeyConfigured(
        "API_INDONESIA_KEY",
        "your_api_indonesia_key_here"
      ),
    },
  };

  if (weather.live && elevation.live) {
    cachedBundle = { data: bundle, expiresAt: Date.now() + CACHE_TTL_MS };
  }
  return bundle;
}
