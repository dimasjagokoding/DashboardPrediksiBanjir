"""Engine kalkulasi potensi banjir, ketinggian air (cm), dan estimasi waktu surut (jam)."""

from __future__ import annotations

from typing import Any

from backend.locations import MonitoringLocation


def compute_topography_factor(elevation_m: float) -> float:
    """Faktor cekungan topografi (k_topo) berdasarkan elevasi tanah (MDPL)."""
    if elevation_m <= 3.0:
        return 1.35
    if elevation_m <= 6.0:
        return 1.15
    return 1.0


def classify_flood_status(water_level_cm: float) -> tuple[str, str]:
    """Klasifikasi status genangan berdasarkan ketinggian air (cm)."""
    if water_level_cm < 5.0:
        return "Aman", "safe"
    if water_level_cm < 15.0:
        return "Genangan Ringan", "minor"
    if water_level_cm < 30.0:
        return "Banjir Sedang", "moderate"
    return "Banjir Tinggi", "severe"


def predict_location_flood(
    location: MonitoringLocation,
    hourly_forecast: list[dict[str, Any]],
    elevation_m: float,
    river_discharge_m3s: float | None,
    is_high_tide: bool,
    hours_until_low_tide: float,
    simulated_extra_rain_mm_hr: float = 0.0,
) -> dict[str, Any]:
    """Menghitung estimasi tinggi air (cm) dan waktu surut (jam) untuk satu titik pantau."""
    k_topo = compute_topography_factor(elevation_m)
    drainage_efficiency = 0.60 if is_high_tide else 1.0
    effective_drainage_mm_hr = round(location["drainage_capacity_mm_hr"] * drainage_efficiency, 2)

    # Jika forecast kosong (fallback), tetap buat 12 slot nol agar simulasi tetap akurat
    slots = hourly_forecast if hourly_forecast else [
        {
            "time": f"+{i + 1}j",
            "precipitation_mm": 0.0,
            "rain_mm": 0.0,
            "effective_rain_mm": 0.0,
        }
        for i in range(12)
    ]

    total_rain_12h_mm = 0.0
    peak_rain_mm_hr = 0.0
    total_excess_rain_mm = 0.0
    hourly_breakdown: list[dict[str, Any]] = []

    for slot in slots:
        base_rain = float(slot.get("effective_rain_mm", 0.0))
        rain_with_sim = round(base_rain + simulated_extra_rain_mm_hr, 2)
        excess_mm = max(0.0, rain_with_sim - effective_drainage_mm_hr)

        total_rain_12h_mm += rain_with_sim
        peak_rain_mm_hr = max(peak_rain_mm_hr, rain_with_sim)
        total_excess_rain_mm += excess_mm

        hourly_breakdown.append(
            {
                "time": slot["time"],
                "rain_mm": rain_with_sim,
                "excess_mm": round(excess_mm, 2),
            }
        )

    # Kontribusi luapan sungai jika proyeksi GloFAS melampaui ambang lokal
    river_overflow_mm = 0.0
    river_status = "Normal"
    if river_discharge_m3s is not None:
        ratio = river_discharge_m3s / max(location["river_threshold_m3s"], 1.0)
        if ratio >= 1.25:
            river_status = "Siaga Luapan"
            river_overflow_mm = (river_discharge_m3s - location["river_threshold_m3s"]) * 0.8
        elif ratio >= 0.9:
            river_status = "Waspada Debit"
            river_overflow_mm = max(0.0, (river_discharge_m3s - location["river_threshold_m3s"]) * 0.4)
    else:
        river_status = "Data Pesisir"

    water_level_mm = (total_excess_rain_mm + river_overflow_mm) * k_topo
    water_level_cm = round(water_level_mm / 10.0, 1)
    status_label, status_level = classify_flood_status(water_level_cm)

    if water_level_cm < 1.0:
        recession_hours = 0.0
    else:
        total_drain_rate_mm_hr = effective_drainage_mm_hr + location["pump_capacity_mm_hr"]
        base_recession_hours = water_level_mm / max(total_drain_rate_mm_hr, 1.0)
        tide_delay_hours = (hours_until_low_tide * 0.65) if is_high_tide else 0.0
        recession_hours = round(base_recession_hours + tide_delay_hours, 1)

    is_flood_risk = water_level_cm >= 5.0

    return {
        "id": location["id"],
        "name": location["name"],
        "region": location["region"],
        "district": location["district"],
        "latitude": location["latitude"],
        "longitude": location["longitude"],
        "watershed": location["watershed"],
        "notes": location["notes"],
        "elevation_mdpl": elevation_m,
        "topography_factor": k_topo,
        "drainage_capacity_mm_hr": location["drainage_capacity_mm_hr"],
        "effective_drainage_mm_hr": effective_drainage_mm_hr,
        "pump_capacity_mm_hr": location["pump_capacity_mm_hr"],
        "total_rain_12h_mm": round(total_rain_12h_mm, 1),
        "peak_rain_mm_hr": round(peak_rain_mm_hr, 1),
        "river_discharge_m3s": river_discharge_m3s,
        "river_threshold_m3s": location["river_threshold_m3s"],
        "river_status": river_status,
        "estimated_water_level_cm": water_level_cm,
        "estimated_recession_hours": recession_hours,
        "status": status_label,
        "status_level": status_level,
        "is_flood_risk": is_flood_risk,
        "hourly_forecast": hourly_breakdown,
    }


def build_prediction_report(
    locations: list[MonitoringLocation],
    bundle: dict[str, Any],
    is_high_tide: bool,
    hours_until_low_tide: float,
    tide_source: str = "manual",
    simulated_extra_rain_mm_hr: float = 0.0,
) -> dict[str, Any]:
    """Merangkum prediksi seluruh titik pantau Surabaya-Sidoarjo."""
    predictions: list[dict[str, Any]] = []
    for idx, loc in enumerate(locations):
        pred = predict_location_flood(
            location=loc,
            hourly_forecast=bundle["weather_series"][idx],
            elevation_m=bundle["elevations"][idx],
            river_discharge_m3s=bundle["discharges"][idx],
            is_high_tide=is_high_tide,
            hours_until_low_tide=hours_until_low_tide,
            simulated_extra_rain_mm_hr=simulated_extra_rain_mm_hr,
        )
        predictions.append(pred)

    affected = [p for p in predictions if p["is_flood_risk"]]
    highest = max(predictions, key=lambda p: p["estimated_water_level_cm"], default=None)

    return {
        "generated_at": bundle["fetched_at"],
        "region_coverage": "Surabaya & Sidoarjo",
        "simulation_mode": simulated_extra_rain_mm_hr > 0,
        "simulated_extra_rain_mm_hr": simulated_extra_rain_mm_hr,
        "tide": {
            "is_high_tide": is_high_tide,
            "hours_until_low_tide": hours_until_low_tide if is_high_tide else 0.0,
            "drainage_efficiency_pct": 60 if is_high_tide else 100,
            "source": tide_source,
        },
        "summary": {
            "total_monitoring_points": len(predictions),
            "flood_risk_count": len(affected),
            "safe_count": len(predictions) - len(affected),
            "affected_areas": [p["name"] for p in affected],
            "highest_water_level_cm": highest["estimated_water_level_cm"] if highest else 0.0,
            "highest_risk_location": highest["name"] if highest else "-",
            "max_recession_hours": max((p["estimated_recession_hours"] for p in predictions), default=0.0),
        },
        "data_sources": bundle["sources"],
        "locations": predictions,
    }
