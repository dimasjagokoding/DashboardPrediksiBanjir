import { NextRequest, NextResponse } from "next/server";

import { buildPredictionReport } from "@/lib/flood-engine";
import { MONITORING_LOCATIONS } from "@/lib/locations";
import {
  fetchEnvironmentalBundle,
  fetchOptionalStormglassTide,
} from "@/lib/services";

function parseBooleanParam(raw: string | null): boolean | null | "invalid" {
  if (raw === null || raw === "") return null;
  const lowered = raw.trim().toLowerCase();
  if (lowered === "true" || lowered === "1") return true;
  if (lowered === "false" || lowered === "0") return false;
  return "invalid";
}

function parseBoundedNumber(
  raw: string | null,
  defaultValue: number,
  min: number,
  max: number
): number | "invalid" {
  if (raw === null || raw === "") return defaultValue;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return "invalid";
  }
  return parsed;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const parsedHighTide = parseBooleanParam(searchParams.get("is_high_tide"));
  if (parsedHighTide === "invalid") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_QUERY_PARAM",
          message: "Parameter 'is_high_tide' harus bernilai boolean (true/false).",
          details: { field: "is_high_tide" },
        },
      },
      { status: 400 }
    );
  }

  const parsedHoursUntilLow = parseBoundedNumber(
    searchParams.get("hours_until_low_tide"),
    2.0,
    0,
    24
  );
  if (parsedHoursUntilLow === "invalid") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_QUERY_PARAM",
          message:
            "Parameter 'hours_until_low_tide' harus berupa angka antara 0 hingga 24.",
          details: { field: "hours_until_low_tide", min: 0, max: 24 },
        },
      },
      { status: 400 }
    );
  }

  const parsedExtraRain = parseBoundedNumber(
    searchParams.get("simulated_extra_rain_mm_hr"),
    0,
    0,
    120
  );
  if (parsedExtraRain === "invalid") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_QUERY_PARAM",
          message:
            "Parameter 'simulated_extra_rain_mm_hr' harus berupa angka antara 0 hingga 120.",
          details: { field: "simulated_extra_rain_mm_hr", min: 0, max: 120 },
        },
      },
      { status: 400 }
    );
  }

  let effectiveHighTide = parsedHighTide ?? false;
  let effectiveHoursUntilLow = parsedHoursUntilLow;
  let tideSource = "manual";

  if (parsedHighTide === null) {
    const liveTide = await fetchOptionalStormglassTide();
    if (liveTide) {
      effectiveHighTide = liveTide.is_high_tide;
      effectiveHoursUntilLow = liveTide.hours_until_low_tide;
      tideSource = liveTide.source;
    }
  }

  const forceRefresh = searchParams.get("refresh") === "true";

  try {
    const bundle = await fetchEnvironmentalBundle(
      MONITORING_LOCATIONS,
      forceRefresh
    );
    const report = buildPredictionReport({
      locations: MONITORING_LOCATIONS,
      bundle,
      isHighTide: effectiveHighTide,
      hoursUntilLowTide: effectiveHoursUntilLow,
      tideSource,
      simulatedExtraRainMmHr: parsedExtraRain,
    });

    return NextResponse.json(report, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "UPSTREAM_FETCH_ERROR",
          message:
            "Gagal memproses data prediksi banjir saat ini. Silakan coba beberapa saat lagi.",
        },
      },
      { status: 500 }
    );
  }
}
