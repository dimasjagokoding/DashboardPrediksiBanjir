import type {
  EnvironmentalBundle,
  FloodStatusLevel,
  HourlyForecastBreakdown,
  HourlyRainPoint,
  LocationPrediction,
  MonitoringLocation,
  PredictionReport,
} from "./types";

export function computeTopographyFactor(elevationM: number): number {
  if (elevationM <= 3.0) return 1.35;
  if (elevationM <= 6.0) return 1.15;
  return 1.0;
}

export function classifyFloodStatus(waterLevelCm: number): {
  label: string;
  level: FloodStatusLevel;
} {
  if (waterLevelCm < 5.0) return { label: "Aman", level: "safe" };
  if (waterLevelCm < 15.0) return { label: "Genangan Ringan", level: "minor" };
  if (waterLevelCm < 30.0) return { label: "Banjir Sedang", level: "moderate" };
  return { label: "Banjir Tinggi", level: "severe" };
}

export function predictLocationFlood(params: {
  location: MonitoringLocation;
  hourlyForecast: HourlyRainPoint[];
  elevationM: number;
  riverDischargeM3s: number | null;
  isHighTide: boolean;
  hoursUntilLowTide: number;
  simulatedExtraRainMmHr?: number;
}): LocationPrediction {
  const {
    location,
    hourlyForecast,
    elevationM,
    riverDischargeM3s,
    isHighTide,
    hoursUntilLowTide,
    simulatedExtraRainMmHr = 0,
  } = params;

  const kTopo = computeTopographyFactor(elevationM);
  const drainageEfficiency = isHighTide ? 0.6 : 1.0;
  const effectiveDrainage =
    Math.round(location.drainage_capacity_mm_hr * drainageEfficiency * 100) /
    100;

  const slots: HourlyRainPoint[] =
    hourlyForecast.length > 0
      ? hourlyForecast
      : Array.from({ length: 12 }, (_, idx) => ({
          time: `+${idx + 1}j`,
          precipitation_mm: 0,
          rain_mm: 0,
          effective_rain_mm: 0,
        }));

  let totalRain12h = 0;
  let peakRain = 0;
  let totalExcessRain = 0;
  const hourlyBreakdown: HourlyForecastBreakdown[] = [];

  for (const slot of slots) {
    const rainWithSim =
      Math.round((slot.effective_rain_mm + simulatedExtraRainMmHr) * 100) / 100;
    const excess = Math.max(0, rainWithSim - effectiveDrainage);
    totalRain12h += rainWithSim;
    peakRain = Math.max(peakRain, rainWithSim);
    totalExcessRain += excess;
    hourlyBreakdown.push({
      time: slot.time,
      rain_mm: rainWithSim,
      excess_mm: Math.round(excess * 100) / 100,
    });
  }

  let riverOverflowMm = 0;
  let riverStatus = "Normal";
  if (riverDischargeM3s !== null) {
    const ratio = riverDischargeM3s / Math.max(location.river_threshold_m3s, 1);
    if (ratio >= 1.25) {
      riverStatus = "Siaga Luapan";
      riverOverflowMm =
        (riverDischargeM3s - location.river_threshold_m3s) * 0.8;
    } else if (ratio >= 0.9) {
      riverStatus = "Waspada Debit";
      riverOverflowMm = Math.max(
        0,
        (riverDischargeM3s - location.river_threshold_m3s) * 0.4
      );
    }
  } else {
    riverStatus = "Data Pesisir";
  }

  const waterLevelMm = (totalExcessRain + riverOverflowMm) * kTopo;
  const waterLevelCm = Math.round((waterLevelMm / 10) * 10) / 10;
  const { label: statusLabel, level: statusLevel } =
    classifyFloodStatus(waterLevelCm);

  let recessionHours = 0;
  if (waterLevelCm >= 1.0) {
    const totalDrainRate = effectiveDrainage + location.pump_capacity_mm_hr;
    const baseHours = waterLevelMm / Math.max(totalDrainRate, 1);
    const tideWait = isHighTide ? hoursUntilLowTide * 0.65 : 0;
    recessionHours = Math.round((baseHours + tideWait) * 10) / 10;
  }

  return {
    id: location.id,
    name: location.name,
    region: location.region,
    district: location.district,
    latitude: location.latitude,
    longitude: location.longitude,
    watershed: location.watershed,
    notes: location.notes,
    elevation_mdpl: elevationM,
    topography_factor: kTopo,
    drainage_capacity_mm_hr: location.drainage_capacity_mm_hr,
    effective_drainage_mm_hr: effectiveDrainage,
    pump_capacity_mm_hr: location.pump_capacity_mm_hr,
    total_rain_12h_mm: Math.round(totalRain12h * 10) / 10,
    peak_rain_mm_hr: Math.round(peakRain * 10) / 10,
    river_discharge_m3s: riverDischargeM3s,
    river_threshold_m3s: location.river_threshold_m3s,
    river_status: riverStatus,
    estimated_water_level_cm: waterLevelCm,
    estimated_recession_hours: recessionHours,
    status: statusLabel,
    status_level: statusLevel,
    is_flood_risk: waterLevelCm >= 5.0,
    hourly_forecast: hourlyBreakdown,
  };
}

export function buildPredictionReport(params: {
  locations: MonitoringLocation[];
  bundle: EnvironmentalBundle;
  isHighTide: boolean;
  hoursUntilLowTide: number;
  tideSource?: string;
  simulatedExtraRainMmHr?: number;
}): PredictionReport {
  const {
    locations,
    bundle,
    isHighTide,
    hoursUntilLowTide,
    tideSource = "manual",
    simulatedExtraRainMmHr = 0,
  } = params;

  const predictions = locations.map((loc, idx) =>
    predictLocationFlood({
      location: loc,
      hourlyForecast: bundle.weather_series[idx] ?? [],
      elevationM: bundle.elevations[idx] ?? loc.fallback_elevation_m,
      riverDischargeM3s: bundle.discharges[idx] ?? null,
      isHighTide,
      hoursUntilLowTide,
      simulatedExtraRainMmHr,
    })
  );

  const affected = predictions.filter((p) => p.is_flood_risk);
  const highest = predictions.reduce<LocationPrediction | null>(
    (acc, cur) =>
      !acc || cur.estimated_water_level_cm > acc.estimated_water_level_cm
        ? cur
        : acc,
    null
  );

  return {
    generated_at: bundle.fetched_at,
    region_coverage: "Surabaya & Sidoarjo",
    simulation_mode: simulatedExtraRainMmHr > 0,
    simulated_extra_rain_mm_hr: simulatedExtraRainMmHr,
    tide: {
      is_high_tide: isHighTide,
      hours_until_low_tide: isHighTide ? hoursUntilLowTide : 0,
      drainage_efficiency_pct: isHighTide ? 60 : 100,
      source: tideSource,
    },
    summary: {
      total_monitoring_points: predictions.length,
      flood_risk_count: affected.length,
      safe_count: predictions.length - affected.length,
      affected_areas: affected.map((a) => a.name),
      highest_water_level_cm: highest?.estimated_water_level_cm ?? 0,
      highest_risk_location: highest?.name ?? "-",
      max_recession_hours: predictions.reduce(
        (max, p) => Math.max(max, p.estimated_recession_hours),
        0
      ),
    },
    data_sources: bundle.sources,
    locations: predictions,
  };
}
