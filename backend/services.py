"""Integrasi API eksternal: Open-Meteo (Weather, Elevation, Flood) & opsional Tide/Weather APIs."""

from __future__ import annotations

import os
import time
from datetime import datetime, timedelta, timezone
from typing import Any

import requests
from dotenv import load_dotenv

from backend.locations import MonitoringLocation

load_dotenv()

OPEN_METEO_WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_ELEVATION_URL = "https://api.open-meteo.com/v1/elevation"
OPEN_METEO_FLOOD_URL = "https://flood-api.open-meteo.com/v1/flood"
STORMGLASS_TIDE_URL = "https://api.stormglass.io/v2/tide/extremes/point"

WIB = timezone(timedelta(hours=7))
REQUEST_TIMEOUT_SECONDS = 12
CACHE_TTL_SECONDS = 180.0
_CACHED_BUNDLE: tuple[float, dict[str, Any]] | None = None


def _normalize_batch_response(payload: Any, expected_len: int) -> list[dict[str, Any]]:
    """Open-Meteo returns an object for 1 coordinate and a list for multiple coordinates."""
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        return [payload] * expected_len if expected_len == 1 else [payload]
    return []


def _slice_next_12_hours(hourly: dict[str, Any]) -> list[dict[str, Any]]:
    """Extract the next 12 hourly rainfall data points from current Asia/Jakarta hour."""
    times: list[str] = hourly.get("time", [])
    precip: list[float | None] = hourly.get("precipitation", [])
    rain: list[float | None] = hourly.get("rain", [])

    if not times:
        return []

    now_wib = datetime.now(WIB).strftime("%Y-%m-%dT%H:00")
    start_idx = 0
    for idx, ts in enumerate(times):
        if ts >= now_wib:
            start_idx = idx
            break

    sliced: list[dict[str, Any]] = []
    for idx in range(start_idx, min(start_idx + 12, len(times))):
        p_val = float(precip[idx] or 0.0) if idx < len(precip) else 0.0
        r_val = float(rain[idx] or 0.0) if idx < len(rain) else 0.0
        sliced.append(
            {
                "time": times[idx],
                "precipitation_mm": round(p_val, 2),
                "rain_mm": round(r_val, 2),
                "effective_rain_mm": round(max(p_val, r_val), 2),
            }
        )
    return sliced


def fetch_open_meteo_weather(locations: list[MonitoringLocation]) -> tuple[list[list[dict[str, Any]]], bool]:
    """Fetch hourly precipitation and rain from Open-Meteo Weather API."""
    lats = ",".join(str(loc["latitude"]) for loc in locations)
    lons = ",".join(str(loc["longitude"]) for loc in locations)

    try:
        resp = requests.get(
            OPEN_METEO_WEATHER_URL,
            params={
                "latitude": lats,
                "longitude": lons,
                "hourly": "precipitation,rain",
                "timezone": "Asia/Jakarta",
                "forecast_days": 2,
            },
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        items = _normalize_batch_response(resp.json(), len(locations))
        result = [
            _slice_next_12_hours(items[i].get("hourly", {})) if i < len(items) else []
            for i in range(len(locations))
        ]
        return result, True
    except requests.RequestException:
        return [[] for _ in locations], False


def fetch_open_meteo_elevation(locations: list[MonitoringLocation]) -> tuple[list[float], bool]:
    """Fetch terrain elevation (MDPL) from Open-Meteo Elevation API."""
    lats = ",".join(str(loc["latitude"]) for loc in locations)
    lons = ",".join(str(loc["longitude"]) for loc in locations)

    try:
        resp = requests.get(
            OPEN_METEO_ELEVATION_URL,
            params={"latitude": lats, "longitude": lons},
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        data = resp.json()
        raw_elevations = data.get("elevation", [])
        elevations: list[float] = []
        for idx, loc in enumerate(locations):
            if idx < len(raw_elevations) and raw_elevations[idx] is not None:
                elevations.append(round(float(raw_elevations[idx]), 1))
            else:
                elevations.append(loc["fallback_elevation_m"])
        return elevations, True
    except requests.RequestException:
        return [loc["fallback_elevation_m"] for loc in locations], False


def fetch_open_meteo_flood(locations: list[MonitoringLocation]) -> tuple[list[float | None], bool]:
    """Fetch river discharge projection (m3/s) from Open-Meteo Flood API (GloFAS)."""
    lats = ",".join(str(loc["latitude"]) for loc in locations)
    lons = ",".join(str(loc["longitude"]) for loc in locations)

    try:
        resp = requests.get(
            OPEN_METEO_FLOOD_URL,
            params={
                "latitude": lats,
                "longitude": lons,
                "daily": "river_discharge",
                "forecast_days": 3,
            },
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        items = _normalize_batch_response(resp.json(), len(locations))
        discharges: list[float | None] = []
        for idx in range(len(locations)):
            if idx < len(items):
                daily_vals = items[idx].get("daily", {}).get("river_discharge", [])
                numeric_vals = [float(v) for v in daily_vals if v is not None]
                discharges.append(round(max(numeric_vals), 2) if numeric_vals else None)
            else:
                discharges.append(None)
        return discharges, True
    except requests.RequestException:
        return [None for _ in locations], False


def fetch_optional_stormglass_tide() -> dict[str, Any] | None:
    """Optional live tide check via Stormglass.io if STORMGLASS_API_KEY is configured."""
    api_key = os.getenv("STORMGLASS_API_KEY", "").strip()
    if not api_key or api_key == "your_stormglass_key_here":
        return None

    now_utc = datetime.now(timezone.utc)
    end_utc = now_utc + timedelta(hours=12)
    try:
        resp = requests.get(
            STORMGLASS_TIDE_URL,
            params={
                "lat": -7.2000,
                "lng": 112.7300,
                "start": now_utc.isoformat(),
                "end": end_utc.isoformat(),
            },
            headers={"Authorization": api_key},
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        extremes = resp.json().get("data", [])
        if not extremes:
            return None

        next_event = extremes[0]
        event_time = datetime.fromisoformat(next_event["time"].replace("Z", "+00:00"))
        hours_until = max(0.0, round((event_time - now_utc).total_seconds() / 3600.0, 1))
        is_high = next_event.get("type") == "low"
        return {
            "is_high_tide": is_high,
            "hours_until_low_tide": hours_until if is_high else 0.0,
            "source": "stormglass",
        }
    except (requests.RequestException, ValueError, KeyError):
        return None


def fetch_environmental_bundle(
    locations: list[MonitoringLocation],
    force_refresh: bool = False,
) -> dict[str, Any]:
    """Fetch all required Open-Meteo telemetry for Surabaya-Sidoarjo monitoring points."""
    global _CACHED_BUNDLE
    now_ts = time.monotonic()
    if not force_refresh and _CACHED_BUNDLE is not None and now_ts < _CACHED_BUNDLE[0]:
        return _CACHED_BUNDLE[1]

    weather_series, weather_ok = fetch_open_meteo_weather(locations)
    elevations, elevation_ok = fetch_open_meteo_elevation(locations)
    discharges, flood_ok = fetch_open_meteo_flood(locations)

    bundle = {
        "fetched_at": datetime.now(WIB).isoformat(),
        "weather_series": weather_series,
        "elevations": elevations,
        "discharges": discharges,
        "sources": {
            "open_meteo_weather": "live" if weather_ok else "fallback",
            "open_meteo_elevation": "live" if elevation_ok else "fallback",
            "open_meteo_flood": "live" if flood_ok else "unavailable",
            "stormglass_configured": bool(
                os.getenv("STORMGLASS_API_KEY", "").strip()
                and os.getenv("STORMGLASS_API_KEY", "").strip() != "your_stormglass_key_here"
            ),
            "openweather_configured": bool(
                os.getenv("OPENWEATHER_API_KEY", "").strip()
                and os.getenv("OPENWEATHER_API_KEY", "").strip() != "your_openweather_key_here"
            ),
            "bmkg_configured": bool(
                os.getenv("API_INDONESIA_KEY", "").strip()
                and os.getenv("API_INDONESIA_KEY", "").strip() != "your_api_indonesia_key_here"
            ),
        },
    }
    if weather_ok and elevation_ok:
        _CACHED_BUNDLE = (now_ts + CACHE_TTL_SECONDS, bundle)
    return bundle
