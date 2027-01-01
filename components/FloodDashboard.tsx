"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Clock,
  CloudRain,
  Compass,
  Droplets,
  MapPin,
  RefreshCw,
  Waves,
} from "lucide-react";
import type {
  FloodStatusLevel,
  LocationPrediction,
  PredictionReport,
} from "@/lib/types";

const FloodMap = dynamic(() => import("@/components/FloodMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[380px] sm:h-[480px] lg:h-[540px] bg-[#EFE8DA] flex items-center justify-center text-xs font-mono uppercase tracking-[0.18em] text-[#1E1714]/60">
      Memuat peta spasial Surabaya &amp; Sidoarjo...
    </div>
  ),
});

const STATUS_BADGE: Record<
  FloodStatusLevel,
  { dot: string; text: string; bg: string; border: string }
> = {
  safe: {
    dot: "bg-[#2E6F40]",
    text: "text-[#225430]",
    bg: "bg-[#2E6F40]/10",
    border: "border-[#2E6F40]/30",
  },
  minor: {
    dot: "bg-[#B8860B]",
    text: "text-[#7A5704]",
    bg: "bg-[#B8860B]/12",
    border: "border-[#B8860B]/35",
  },
  moderate: {
    dot: "bg-[#C85A17]",
    text: "text-[#8F3B09]",
    bg: "bg-[#C85A17]/12",
    border: "border-[#C85A17]/35",
  },
  severe: {
    dot: "bg-[#8E1B2C]",
    text: "text-[#8E1B2C]",
    bg: "bg-[#8E1B2C]/12",
    border: "border-[#8E1B2C]/40",
  },
};

const SCENARIO_PRESETS = [
  { label: "Real-Time", extraRain: 0, highTide: false, hours: 2.5 },
  { label: "Hujan Lebat + Pasang", extraRain: 25, highTide: true, hours: 3.5 },
  { label: "Ekstrem + Rob", extraRain: 45, highTide: true, hours: 5.0 },
];

function formatHourLabel(isoTime: string): string {
  if (isoTime.includes("T")) {
    return isoTime.slice(11, 16);
  }
  return isoTime;
}

function formatGeneratedAt(iso: string): string {
  if (!iso) return "—";
  return `${iso.replace("T", " ").slice(0, 16)} WIB`;
}

export default function FloodDashboard() {
  const [report, setReport] = useState<PredictionReport | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isHighTide, setIsHighTide] = useState<boolean>(false);
  const [hoursUntilLowTide, setHoursUntilLowTide] = useState<number>(2.5);
  const [simulatedExtraRain, setSimulatedExtraRain] = useState<number>(0);

  const [regionFilter, setRegionFilter] = useState<
    "Semua" | "Surabaya" | "Sidoarjo"
  >("Semua");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const fetchPrediction = useCallback(
    async (opts: {
      highTide: boolean;
      hoursLow: number;
      extraRain: number;
      forceRefresh?: boolean;
    }) => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({
          is_high_tide: String(opts.highTide),
          hours_until_low_tide: String(opts.hoursLow),
          simulated_extra_rain_mm_hr: String(opts.extraRain),
        });
        if (opts.forceRefresh) {
          params.set("refresh", "true");
        }
        const response = await fetch(`/api/predict?${params.toString()}`, {
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(`Server merespons status ${response.status}`);
        }
        const data = (await response.json()) as PredictionReport;
        setReport(data);
        setSelectedId((prev) =>
          prev && data.locations.some((loc) => loc.id === prev)
            ? prev
            : data.locations[0]?.id ?? null
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Gagal mengambil data telemetri Open-Meteo."
        );
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPrediction({
        highTide: isHighTide,
        hoursLow: hoursUntilLowTide,
        extraRain: simulatedExtraRain,
      });
    }, 180);

    return () => clearTimeout(timer);
  }, [isHighTide, hoursUntilLowTide, simulatedExtraRain, fetchPrediction]);

  const filteredLocations = useMemo<LocationPrediction[]>(() => {
    if (!report) return [];
    if (regionFilter === "Semua") return report.locations;
    return report.locations.filter((loc) => loc.region === regionFilter);
  }, [report, regionFilter]);

  const selectedLocation = useMemo<LocationPrediction | null>(() => {
    if (!report) return null;
    return (
      report.locations.find((loc) => loc.id === selectedId) ??
      report.locations[0] ??
      null
    );
  }, [report, selectedId]);

  const maxHourlyRain = useMemo(() => {
    if (!selectedLocation) return 10;
    const peak = Math.max(
      ...selectedLocation.hourly_forecast.map((h) => h.rain_mm),
      selectedLocation.effective_drainage_mm_hr,
      10
    );
    return peak;
  }, [selectedLocation]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F2E9] text-[#1E1714]">
      {/* Masthead Editorial */}
      <header className="border-b border-[#1E1714]/15 bg-[#F7F2E9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-5 pb-7">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#C19A6B]/45 text-[11px] font-mono uppercase tracking-[0.18em] text-[#1E1714]/65">
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-2 h-2 rounded-full bg-[#8E1B2C]" />
              <span>Buletin Hidrologi Metropolitan</span>
              <span className="hidden sm:inline text-[#C19A6B]">/</span>
              <span className="hidden sm:inline">Surabaya &amp; Sidoarjo</span>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`px-2 py-0.5 border text-[10px] tracking-[0.14em] ${
                  simulatedExtraRain > 0
                    ? "border-[#8E1B2C]/40 bg-[#8E1B2C]/10 text-[#8E1B2C]"
                    : "border-[#2E6F40]/35 bg-[#2E6F40]/10 text-[#225430]"
                }`}
              >
                {simulatedExtraRain > 0
                  ? `Simulasi +${simulatedExtraRain} mm/j`
                  : "Telemetri Real-Time"}
              </span>
              <span>
                {report
                  ? formatGeneratedAt(report.generated_at)
                  : "Menghubungkan..."}
              </span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
            <div className="lg:col-span-8">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E1B2C] mb-2">
                Sistem Peringatan Dini Genangan &amp; Backwater Pesisir
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.35rem] font-medium tracking-tight text-[#1E1714] leading-[1.05]">
                Dashboard Prediksi Banjir
              </h1>
              <p className="mt-3 text-sm sm:text-[15px] text-[#1E1714]/75 max-w-2xl leading-relaxed">
                Integrasi prakiraan curah hujan 12 jam, elevasi topografi
                (MDPL), proyeksi debit sungai GloFAS, dan simulasi pasang surut
                laut untuk memetakan tinggi genangan serta estimasi waktu surut.
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
              <button
                type="button"
                onClick={() =>
                  void fetchPrediction({
                    highTide: isHighTide,
                    hoursLow: hoursUntilLowTide,
                    extraRain: simulatedExtraRain,
                    forceRefresh: true,
                  })
                }
                disabled={isLoading}
                className="inline-flex items-center gap-2 px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] bg-[#8E1B2C] text-[#F7F2E9] hover:bg-[#1E1714] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
                />
                {isLoading ? "Memperbarui..." : "Perbarui Data"}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 flex-1 space-y-10">
        {errorMsg && (
          <div
            role="alert"
            className="border border-[#8E1B2C]/40 bg-[#8E1B2C]/8 px-5 py-4 flex items-start gap-3 text-sm text-[#8E1B2C]"
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Gangguan Pembaruan Data</p>
              <p className="text-[#1E1714]/80 mt-0.5">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* Ringkasan Statistik */}
        <section
          aria-label="Ringkasan statistik banjir"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#1E1714]/15 divide-y sm:divide-y-0 sm:divide-x divide-[#1E1714]/15 bg-[#F7F2E9]"
        >
          <article className="p-5 sm:p-6">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.16em] text-[#1E1714]/60">
              <span>Titik Pantau</span>
              <MapPin className="w-3.5 h-3.5 text-[#C19A6B]" />
            </div>
            <p className="font-serif text-4xl font-medium mt-3 tabular-nums">
              {report ? report.summary.total_monitoring_points : "—"}
            </p>
            <p className="text-xs text-[#1E1714]/65 mt-1.5">
              4 koridor Surabaya &bull; 3 koridor Sidoarjo
            </p>
          </article>

          <article className="p-5 sm:p-6">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.16em] text-[#1E1714]/60">
              <span>Berpotensi Banjir</span>
              <AlertTriangle className="w-3.5 h-3.5 text-[#8E1B2C]" />
            </div>
            <p
              className={`font-serif text-4xl font-medium mt-3 tabular-nums ${
                (report?.summary.flood_risk_count ?? 0) > 0
                  ? "text-[#8E1B2C]"
                  : "text-[#2E6F40]"
              }`}
            >
              {report ? report.summary.flood_risk_count : "—"}
            </p>
            <p className="text-xs text-[#1E1714]/65 mt-1.5 truncate">
              {report
                ? report.summary.affected_areas.length > 0
                  ? report.summary.affected_areas.slice(0, 2).join(", ") +
                    (report.summary.affected_areas.length > 2
                      ? ` +${report.summary.affected_areas.length - 2} lainnya`
                      : "")
                  : "Semua titik terpantau aman (< 5 cm)"
                : "Mengkalkulasi..."}
            </p>
          </article>

          <article className="p-5 sm:p-6">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.16em] text-[#1E1714]/60">
              <span>Genangan Tertinggi</span>
              <Droplets className="w-3.5 h-3.5 text-[#C19A6B]" />
            </div>
            <p className="font-serif text-4xl font-medium mt-3 tabular-nums">
              {report ? `${report.summary.highest_water_level_cm} cm` : "—"}
            </p>
            <p className="text-xs text-[#1E1714]/65 mt-1.5 truncate">
              {report
                ? `${report.summary.highest_risk_location} • Surut maks ${report.summary.max_recession_hours} jam`
                : "Menunggu data elevasi"}
            </p>
          </article>

          <article className="p-5 sm:p-6">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.16em] text-[#1E1714]/60">
              <span>Efektivitas Drainase</span>
              <Waves className="w-3.5 h-3.5 text-[#8E1B2C]" />
            </div>
            <p className="font-serif text-4xl font-medium mt-3 tabular-nums">
              {report ? `${report.tide.drainage_efficiency_pct}%` : "—"}
            </p>
            <p className="text-xs text-[#1E1714]/65 mt-1.5">
              {isHighTide
                ? `Backwater pasang (surut ${hoursUntilLowTide} jam)`
                : "Laut surut — aliran gravitasi optimal"}
            </p>
          </article>
        </section>

        {/* Stage Utama: Peta (8 kolom) + Panel Kontrol & Wilayah Terdampak (4 kolom) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Peta Interaktif */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#1E1714]/15 pb-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#8E1B2C]">
                  Sebaran Spasial
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1E1714]">
                  Peta Titik Rawan Genangan
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#1E1714]/80">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2E6F40]" />
                  Aman (&lt;5cm)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B8860B]" />
                  Ringan (5–14.9)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C85A17]" />
                  Sedang (15–29.9)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#8E1B2C]" />
                  Tinggi (&ge;30)
                </span>
              </div>
            </div>

            <div className="border border-[#1E1714]/20 bg-[#EFE8DA] relative">
              <FloodMap
                locations={report?.locations ?? []}
                selectedId={selectedId}
                onSelectLocation={setSelectedId}
              />
            </div>

            {/* Detail Inspector Titik Terpilih */}
            {selectedLocation && (
              <div className="border border-[#1E1714]/15 bg-[#EFE8DA]/55 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#C19A6B]/45 pb-4">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#8E1B2C]">
                      Detail Titik Terpilih &bull; {selectedLocation.region}
                    </p>
                    <h3 className="font-serif text-2xl font-medium text-[#1E1714] mt-0.5">
                      {selectedLocation.name}
                    </h3>
                    <p className="text-xs text-[#1E1714]/70 mt-1">
                      {selectedLocation.notes}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold border ${STATUS_BADGE[selectedLocation.status_level].bg} ${STATUS_BADGE[selectedLocation.status_level].border} ${STATUS_BADGE[selectedLocation.status_level].text}`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${STATUS_BADGE[selectedLocation.status_level].dot}`}
                    />
                    {selectedLocation.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="font-mono uppercase tracking-[0.12em] text-[#1E1714]/55 block">
                      Elevasi &amp; k_topo
                    </span>
                    <span className="font-mono text-sm font-semibold mt-1 block">
                      {selectedLocation.elevation_mdpl} MDPL (
                      {selectedLocation.topography_factor}x)
                    </span>
                  </div>
                  <div>
                    <span className="font-mono uppercase tracking-[0.12em] text-[#1E1714]/55 block">
                      Drainase Efektif
                    </span>
                    <span className="font-mono text-sm font-semibold mt-1 block">
                      {selectedLocation.effective_drainage_mm_hr} +{" "}
                      {selectedLocation.pump_capacity_mm_hr} mm/j
                    </span>
                  </div>
                  <div>
                    <span className="font-mono uppercase tracking-[0.12em] text-[#1E1714]/55 block">
                      Estimasi Tinggi Air
                    </span>
                    <span className="font-mono text-sm font-semibold text-[#8E1B2C] mt-1 block">
                      {selectedLocation.estimated_water_level_cm} cm
                    </span>
                  </div>
                  <div>
                    <span className="font-mono uppercase tracking-[0.12em] text-[#1E1714]/55 block">
                      Estimasi Surut
                    </span>
                    <span className="font-mono text-sm font-semibold mt-1 block">
                      {selectedLocation.estimated_recession_hours} jam
                    </span>
                  </div>
                </div>

                {/* Mini Grafik Hujan 12 Jam */}
                <div className="pt-2">
                  <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E1714]/60 mb-2.5">
                    <span>Proyeksi Curah Hujan 12 Jam (mm/jam)</span>
                    <span>
                      Batas Drainase: {selectedLocation.effective_drainage_mm_hr}{" "}
                      mm/j
                    </span>
                  </div>
                  <div className="grid grid-cols-12 gap-1.5 items-end h-20 pt-2 border-b border-[#1E1714]/15 pb-1">
                    {selectedLocation.hourly_forecast.map((slot, index) => {
                      const heightPct = Math.max(
                        6,
                        Math.round((slot.rain_mm / maxHourlyRain) * 100)
                      );
                      const exceeds = slot.excess_mm > 0;
                      return (
                        <div
                          key={`${slot.time}-${index}`}
                          className="flex flex-col items-center justify-end h-full group"
                          title={`${formatHourLabel(slot.time)}: ${slot.rain_mm} mm (kelebihan ${slot.excess_mm} mm)`}
                        >
                          <div
                            className={`w-full transition-all ${
                              exceeds ? "bg-[#8E1B2C]" : "bg-[#C19A6B]"
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-12 gap-1.5 mt-1 text-[9px] font-mono text-[#1E1714]/55 text-center">
                    {selectedLocation.hourly_forecast.map((slot, index) => (
                      <span key={`lbl-${slot.time}-${index}`}>
                        {index % 2 === 0 ? formatHourLabel(slot.time) : ""}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Sidebar Kontrol Simulasi Pasang Laut & Daftar Wilayah Terdampak */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="border border-[#1E1714]/15 bg-[#EFE8DA]/55 p-6 space-y-5">
              <div className="border-b border-[#C19A6B]/50 pb-4">
                <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#8E1B2C]">
                  Panel Simulasi Pasang Laut
                </p>
                <h2 className="font-serif text-2xl font-medium text-[#1E1714] mt-1">
                  Kontrol Backwater &amp; Skenario
                </h2>
              </div>

              {/* Preset Skenario Cepat */}
              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E1714]/60">
                  Preset Cepat
                </p>
                <div className="flex flex-wrap gap-2">
                  {SCENARIO_PRESETS.map((preset) => {
                    const active =
                      simulatedExtraRain === preset.extraRain &&
                      isHighTide === preset.highTide;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setSimulatedExtraRain(preset.extraRain);
                          setIsHighTide(preset.highTide);
                          setHoursUntilLowTide(preset.hours);
                        }}
                        className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#1E1714] text-[#F7F2E9] border-[#1E1714]"
                            : "bg-[#F7F2E9] text-[#1E1714] border-[#1E1714]/20 hover:border-[#8E1B2C]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggle Status Pasang Laut */}
              <div className="pt-3 border-t border-[#1E1714]/12">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <label
                      htmlFor="high-tide-toggle"
                      className="text-sm font-semibold text-[#1E1714] block cursor-pointer"
                    >
                      Status Pasang Air Laut
                    </label>
                    <p className="text-xs text-[#1E1714]/65 mt-0.5 leading-relaxed">
                      Saat aktif, kapasitas drainase turun menjadi{" "}
                      <strong className="text-[#8E1B2C]">60%</strong> akibat
                      hambatan arus balik (<em>backwater</em>).
                    </p>
                  </div>
                  <button
                    id="high-tide-toggle"
                    type="button"
                    role="switch"
                    aria-checked={isHighTide}
                    onClick={() => setIsHighTide((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                      isHighTide
                        ? "bg-[#8E1B2C] border-[#8E1B2C]"
                        : "bg-[#F7F2E9] border-[#1E1714]/30"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full transition-transform ${
                        isHighTide
                          ? "translate-x-5.5 bg-[#F7F2E9]"
                          : "translate-x-1 bg-[#1E1714]"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Slider Jam Menuju Surut */}
              <div className="space-y-2 pt-3 border-t border-[#1E1714]/12">
                <div className="flex items-center justify-between text-xs font-mono">
                  <label
                    htmlFor="tide-hours-slider"
                    className="uppercase tracking-[0.12em] text-[#1E1714]/70 inline-flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#C19A6B]" />
                    Jam Menuju Surut
                  </label>
                  <span className="font-semibold text-[#1E1714]">
                    {hoursUntilLowTide.toFixed(1)} jam
                  </span>
                </div>
                <input
                  id="tide-hours-slider"
                  type="range"
                  min={0}
                  max={12}
                  step={0.5}
                  value={hoursUntilLowTide}
                  onChange={(e) => setHoursUntilLowTide(Number(e.target.value))}
                  className="w-full cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-[#1E1714]/50">
                  <span>0 jam</span>
                  <span>6 jam</span>
                  <span>12 jam</span>
                </div>
              </div>

              {/* Slider Stress-Test Curah Hujan */}
              <div className="space-y-2 pt-3 border-t border-[#1E1714]/12">
                <div className="flex items-center justify-between text-xs font-mono">
                  <label
                    htmlFor="sim-rain-slider"
                    className="uppercase tracking-[0.12em] text-[#1E1714]/70 inline-flex items-center gap-1.5"
                  >
                    <CloudRain className="w-3.5 h-3.5 text-[#C19A6B]" />
                    Simulasi Hujan Tambahan
                  </label>
                  <span className="font-semibold text-[#1E1714]">
                    +{simulatedExtraRain} mm/jam
                  </span>
                </div>
                <input
                  id="sim-rain-slider"
                  type="range"
                  min={0}
                  max={60}
                  step={5}
                  value={simulatedExtraRain}
                  onChange={(e) =>
                    setSimulatedExtraRain(Number(e.target.value))
                  }
                  className="w-full cursor-pointer"
                />
                <p className="text-[11px] text-[#1E1714]/60 leading-relaxed">
                  Nilai <code className="font-mono">0 mm/jam</code> menampilkan
                  prakiraan 100% real-time dari Open-Meteo.
                </p>
              </div>
            </div>

            {/* Daftar Wilayah Terdampak */}
            <div className="border border-[#1E1714]/15 bg-[#F7F2E9] p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#1E1714]/12 pb-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#1E1714]/55">
                    Daftar Peringatan
                  </p>
                  <h3 className="font-serif text-xl font-medium text-[#1E1714]">
                    Wilayah Terdampak
                  </h3>
                </div>
                <span className="font-mono text-xs px-2.5 py-1 border border-[#1E1714]/15 bg-[#EFE8DA]">
                  {report ? report.summary.flood_risk_count : 0} titik
                </span>
              </div>

              {report && report.summary.flood_risk_count > 0 ? (
                <ul className="divide-y divide-[#1E1714]/10">
                  {report.locations
                    .filter((loc) => loc.is_flood_risk)
                    .sort(
                      (a, b) =>
                        b.estimated_water_level_cm - a.estimated_water_level_cm
                    )
                    .map((loc) => {
                      const badge = STATUS_BADGE[loc.status_level];
                      return (
                        <li key={loc.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedId(loc.id)}
                            className="w-full text-left py-3 flex items-center justify-between gap-3 hover:bg-[#EFE8DA]/60 px-2 -mx-2 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-[#1E1714] truncate">
                                {loc.name}
                              </p>
                              <p className="text-xs text-[#1E1714]/60">
                                {loc.region} &bull; Surut ~
                                {loc.estimated_recession_hours} jam
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span
                                className={`font-mono text-sm font-semibold ${badge.text}`}
                              >
                                {loc.estimated_water_level_cm} cm
                              </span>
                              <span className="block text-[10px] font-mono uppercase text-[#1E1714]/55">
                                {loc.status}
                              </span>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                </ul>
              ) : (
                <div className="py-4 text-sm text-[#1E1714]/70 leading-relaxed">
                  Saat ini belum ada titik pantau yang melampaui ambang genangan{" "}
                  <span className="font-mono font-medium">5 cm</span>. Aktifkan
                  preset skenario di atas untuk menguji respons sistem saat
                  hujan lebat dan pasang laut.
                </div>
              )}
            </div>
          </aside>
        </section>

        {/* Tabel Rincian Semua Titik Pantau */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E1714]/15 pb-3">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#8E1B2C]">
                Matriks Telemetri Lengkap
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1E1714]">
                Rincian Prediksi per Wilayah
              </h2>
            </div>

            <div className="inline-flex border border-[#1E1714]/20 bg-[#F7F2E9] text-xs font-medium">
              {(["Semua", "Surabaya", "Sidoarjo"] as const).map((region) => (
                <button
                  key={region}
                  type="button"
                  onClick={() => setRegionFilter(region)}
                  className={`px-3.5 py-2 transition-colors cursor-pointer ${
                    regionFilter === region
                      ? "bg-[#1E1714] text-[#F7F2E9]"
                      : "text-[#1E1714]/75 hover:bg-[#EFE8DA]"
                  }`}
                >
                  {region}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto border border-[#1E1714]/15 bg-[#F7F2E9]">
            <table className="w-full text-left border-collapse text-sm min-w-[760px]">
              <thead className="bg-[#EFE8DA]/80 border-b border-[#1E1714]/15 text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E1714]/70">
                <tr>
                  <th className="py-3.5 px-4">Titik Pantau</th>
                  <th className="py-3.5 px-4">Elevasi</th>
                  <th className="py-3.5 px-4">Hujan 12 Jam</th>
                  <th className="py-3.5 px-4">Debit Sungai</th>
                  <th className="py-3.5 px-4">Estimasi Air</th>
                  <th className="py-3.5 px-4">Waktu Surut</th>
                  <th className="py-3.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1714]/10">
                {filteredLocations.map((loc) => {
                  const badge = STATUS_BADGE[loc.status_level];
                  const isSelected = loc.id === selectedId;
                  return (
                    <tr
                      key={loc.id}
                      onClick={() => setSelectedId(loc.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#C19A6B]/18"
                          : "hover:bg-[#EFE8DA]/60"
                      }`}
                    >
                      <td className="py-4 px-4">
                        <div className="font-semibold text-[#1E1714]">
                          {loc.name}
                        </div>
                        <div className="text-xs text-[#1E1714]/60 mt-0.5">
                          {loc.region} &bull; {loc.watershed}
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono text-xs whitespace-nowrap">
                        {loc.elevation_mdpl} MDPL
                        <span className="block text-[10px] text-[#1E1714]/55">
                          k_topo {loc.topography_factor}
                        </span>
                      </td>
                      <td className="py-4 px-4 font-mono text-xs whitespace-nowrap">
                        {loc.total_rain_12h_mm} mm
                        <span className="block text-[10px] text-[#1E1714]/55">
                          Puncak {loc.peak_rain_mm_hr} mm/j
                        </span>
                      </td>
                      <td className="py-4 px-4 font-mono text-xs whitespace-nowrap">
                        {loc.river_discharge_m3s !== null
                          ? `${loc.river_discharge_m3s} m³/s`
                          : "—"}
                        <span className="block text-[10px] text-[#1E1714]/55">
                          {loc.river_status}
                        </span>
                      </td>
                      <td className="py-4 px-4 font-mono font-semibold whitespace-nowrap">
                        {loc.estimated_water_level_cm} cm
                      </td>
                      <td className="py-4 px-4 font-mono text-xs whitespace-nowrap">
                        {loc.estimated_recession_hours} jam
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 border ${badge.bg} ${badge.border} ${badge.text}`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${badge.dot}`}
                          />
                          {loc.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Catatan Metodologi & Status Integrasi API */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-6 border-t border-[#1E1714]/15 pt-8 text-xs text-[#1E1714]/75">
          <div className="md:col-span-7 space-y-2">
            <p className="font-mono uppercase tracking-[0.16em] text-[#8E1B2C] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              Metodologi Model Hidrologi
            </p>
            <p className="leading-relaxed">
              Ketinggian genangan (cm) dihitung dari akumulasi kelebihan curah
              hujan terhadap kapasitas drainase efektif selama 12 jam ke depan,
              dikalikan faktor cekungan topografi (
              <span className="font-mono">k_topo = 1.35</span> untuk elevasi
              &le;3 MDPL, <span className="font-mono">1.15</span> untuk 3.1–6
              MDPL, <span className="font-mono">1.0</span> untuk &gt;6 MDPL)
              serta kontribusi luapan debit sungai GloFAS. Saat laut pasang,
              efektivitas drainase berkurang menjadi{" "}
              <span className="font-mono">60%</span>.
            </p>
          </div>
          <div className="md:col-span-5 space-y-2">
            <p className="font-mono uppercase tracking-[0.16em] text-[#1E1714]/60">
              Status Sumber Data
            </p>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div className="border border-[#1E1714]/12 px-3 py-2 bg-[#EFE8DA]/45">
                Weather API:{" "}
                <strong className="uppercase">
                  {report?.data_sources.open_meteo_weather ?? "..."}
                </strong>
              </div>
              <div className="border border-[#1E1714]/12 px-3 py-2 bg-[#EFE8DA]/45">
                Elevation API:{" "}
                <strong className="uppercase">
                  {report?.data_sources.open_meteo_elevation ?? "..."}
                </strong>
              </div>
              <div className="border border-[#1E1714]/12 px-3 py-2 bg-[#EFE8DA]/45">
                GloFAS Flood:{" "}
                <strong className="uppercase">
                  {report?.data_sources.open_meteo_flood ?? "..."}
                </strong>
              </div>
              <div className="border border-[#1E1714]/12 px-3 py-2 bg-[#EFE8DA]/45">
                Pasang Laut:{" "}
                <strong className="uppercase">
                  {report?.tide.source ?? "manual"}
                </strong>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1E1714]/15 mt-8 py-6 text-xs text-[#1E1714]/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-wrap items-center justify-between gap-2">
          <span>
            Dashboard Prediksi Banjir Surabaya &amp; Sidoarjo &mdash; Open-Meteo
            Hydrology Stack
          </span>
          <span className="font-mono">
            FastAPI (/backend) &bull; Next.js App Router (/app)
          </span>
        </div>
      </footer>
    </div>
  );
}
