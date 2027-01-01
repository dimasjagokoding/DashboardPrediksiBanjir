export type FloodStatusLevel = "safe" | "minor" | "moderate" | "severe";

export interface MonitoringLocation {
  id: string;
  name: string;
  region: "Surabaya" | "Sidoarjo";
  district: string;
  latitude: number;
  longitude: number;
  drainage_capacity_mm_hr: number;
  pump_capacity_mm_hr: number;
  river_threshold_m3s: number;
  fallback_elevation_m: number;
  watershed: string;
  notes: string;
}

export interface HourlyRainPoint {
  time: string;
  precipitation_mm: number;
  rain_mm: number;
  effective_rain_mm: number;
}

export interface HourlyForecastBreakdown {
  time: string;
  rain_mm: number;
  excess_mm: number;
}

export interface LocationPrediction {
  id: string;
  name: string;
  region: "Surabaya" | "Sidoarjo";
  district: string;
  latitude: number;
  longitude: number;
  watershed: string;
  notes: string;
  elevation_mdpl: number;
  topography_factor: number;
  drainage_capacity_mm_hr: number;
  effective_drainage_mm_hr: number;
  pump_capacity_mm_hr: number;
  total_rain_12h_mm: number;
  peak_rain_mm_hr: number;
  river_discharge_m3s: number | null;
  river_threshold_m3s: number;
  river_status: string;
  estimated_water_level_cm: number;
  estimated_recession_hours: number;
  status: string;
  status_level: FloodStatusLevel;
  is_flood_risk: boolean;
  hourly_forecast: HourlyForecastBreakdown[];
}

export interface EnvironmentalBundle {
  fetched_at: string;
  weather_series: HourlyRainPoint[][];
  elevations: number[];
  discharges: Array<number | null>;
  sources: {
    open_meteo_weather: "live" | "fallback";
    open_meteo_elevation: "live" | "fallback";
    open_meteo_flood: "live" | "unavailable";
    stormglass_configured: boolean;
    openweather_configured: boolean;
    bmkg_configured: boolean;
  };
}

export interface PredictionReport {
  generated_at: string;
  region_coverage: string;
  simulation_mode: boolean;
  simulated_extra_rain_mm_hr: number;
  tide: {
    is_high_tide: boolean;
    hours_until_low_tide: number;
    drainage_efficiency_pct: number;
    source: string;
  };
  summary: {
    total_monitoring_points: number;
    flood_risk_count: number;
    safe_count: number;
    affected_areas: string[];
    highest_water_level_cm: number;
    highest_risk_location: string;
    max_recession_hours: number;
  };
  data_sources: EnvironmentalBundle["sources"];
  locations: LocationPrediction[];
}
