"""FastAPI server untuk Dashboard Prediksi Banjir Surabaya & Sidoarjo."""

from __future__ import annotations

from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from backend.flood_engine import build_prediction_report
from backend.locations import MONITORING_LOCATIONS
from backend.services import fetch_environmental_bundle, fetch_optional_stormglass_tide

FRONTEND_INDEX = Path(__file__).resolve().parent.parent / "frontend" / "index.html"

app = FastAPI(
    title="Dashboard Prediksi Banjir Surabaya & Sidoarjo API",
    version="1.0.0",
    description="REST API prediksi banjir berbasis Open-Meteo (Weather, Elevation, Flood) dan simulasi pasang surut laut.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com https://unpkg.com; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com; "
        "font-src 'self' https://fonts.gstatic.com data:; "
        "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://unpkg.com; "
        "connect-src 'self'; "
        "frame-ancestors 'none'"
    )
    return response


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "dashboard-prediksi-banjir"}


@app.get("/api/predict")
def predict_flood(
    is_high_tide: Annotated[
        bool | None,
        Query(description="Status pasang laut (true = pasang / kapasitas drainase 60%, false = surut)"),
    ] = None,
    hours_until_low_tide: Annotated[
        float,
        Query(ge=0.0, le=24.0, description="Estimasi jam menuju air laut surut (0 - 24 jam)"),
    ] = 2.0,
    simulated_extra_rain_mm_hr: Annotated[
        float,
        Query(ge=0.0, le=120.0, description="Tambahan curah hujan simulasi per jam (mm/jam) untuk uji skenario"),
    ] = 0.0,
    refresh: Annotated[
        bool,
        Query(description="Paksa muat ulang cache Open-Meteo"),
    ] = False,
):
    tide_source = "manual"
    effective_high_tide = False if is_high_tide is None else is_high_tide
    effective_hours_until_low = hours_until_low_tide

    if is_high_tide is None:
        live_tide = fetch_optional_stormglass_tide()
        if live_tide:
            effective_high_tide = live_tide["is_high_tide"]
            effective_hours_until_low = live_tide["hours_until_low_tide"]
            tide_source = live_tide["source"]

    bundle = fetch_environmental_bundle(MONITORING_LOCATIONS, force_refresh=refresh)
    report = build_prediction_report(
        locations=MONITORING_LOCATIONS,
        bundle=bundle,
        is_high_tide=effective_high_tide,
        hours_until_low_tide=effective_hours_until_low,
        tide_source=tide_source,
        simulated_extra_rain_mm_hr=simulated_extra_rain_mm_hr,
    )
    return JSONResponse(content=report, status_code=200)


@app.get("/")
def serve_frontend():
    if FRONTEND_INDEX.exists():
        return FileResponse(FRONTEND_INDEX)
    return JSONResponse(
        content={"message": "Backend aktif. Akses /api/predict untuk data prediksi banjir."},
        status_code=200,
    )
