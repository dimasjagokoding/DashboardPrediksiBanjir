"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import type { FloodStatusLevel, LocationPrediction } from "@/lib/types";

export const STATUS_COLOR_MAP: Record<FloodStatusLevel, string> = {
  safe: "#2E6F40",
  minor: "#B8860B",
  moderate: "#C85A17",
  severe: "#8E1B2C",
};

interface FloodMapProps {
  locations: LocationPrediction[];
  selectedId: string | null;
  onSelectLocation: (id: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPopupHtml(loc: LocationPrediction): string {
  const color = STATUS_COLOR_MAP[loc.status_level];
  const riverText =
    loc.river_discharge_m3s !== null
      ? `${loc.river_discharge_m3s} m³/s (${escapeHtml(loc.river_status)})`
      : "Grid pesisir (n/a)";

  return `
    <div style="min-width:225px;font-size:12px;line-height:1.55;color:#1E1714;">
      <div style="font-size:10px;letter-spacing:0.15em;text-transform:uppercase;color:#8E1B2C;font-weight:700;">
        ${escapeHtml(loc.region)} &bull; Kec. ${escapeHtml(loc.district)}
      </div>
      <div style="font-family:var(--font-newsreader),Georgia,serif;font-size:18px;font-weight:600;margin:2px 0 8px;line-height:1.2;">
        ${escapeHtml(loc.name)}
      </div>
      <div style="display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:8px 0;border-top:1px solid rgba(30,23,20,0.14);border-bottom:1px solid rgba(30,23,20,0.14);">
        <span style="color:rgba(30,23,20,0.68);">Elevasi Tanah</span>
        <strong>${loc.elevation_mdpl} MDPL</strong>
        <span style="color:rgba(30,23,20,0.68);">Hujan 12 Jam</span>
        <strong>${loc.total_rain_12h_mm} mm</strong>
        <span style="color:rgba(30,23,20,0.68);">Debit Sungai</span>
        <strong>${riverText}</strong>
        <span style="color:rgba(30,23,20,0.68);">Estimasi Tinggi Air</span>
        <strong style="color:${color};">${loc.estimated_water_level_cm} cm</strong>
        <span style="color:rgba(30,23,20,0.68);">Estimasi Waktu Surut</span>
        <strong>${loc.estimated_recession_hours} jam</strong>
      </div>
      <div style="margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <span style="font-size:11px;color:rgba(30,23,20,0.65);">${escapeHtml(loc.watershed)}</span>
        <span style="display:inline-flex;align-items:center;gap:5px;font-weight:600;font-size:11px;color:${color};">
          <span style="width:7px;height:7px;border-radius:9999px;background:${color};display:inline-block;"></span>
          ${escapeHtml(loc.status)}
        </span>
      </div>
    </div>
  `;
}

export default function FloodMap({
  locations,
  selectedId,
  onSelectLocation,
}: FloodMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.CircleMarker>>(new Map());

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-7.35, 112.725],
      zoom: 11,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    const markersMap = markersByIdRef.current;
    mapRef.current = map;
    layerGroupRef.current = group;

    const handleResize = () => {
      map.invalidateSize();
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      markersMap.clear();
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;

    group.clearLayers();
    markersByIdRef.current.clear();

    locations.forEach((loc) => {
      const color = STATUS_COLOR_MAP[loc.status_level];
      const isSelected = loc.id === selectedId;

      if (loc.is_flood_risk || isSelected) {
        L.circleMarker([loc.latitude, loc.longitude], {
          radius: isSelected ? 18 : 15,
          color,
          weight: isSelected ? 2 : 1,
          opacity: isSelected ? 0.85 : 0.45,
          fillColor: color,
          fillOpacity: isSelected ? 0.16 : 0.1,
          interactive: false,
        }).addTo(group);
      }

      const marker = L.circleMarker([loc.latitude, loc.longitude], {
        radius: loc.is_flood_risk ? 10 : 8,
        color: "#1E1714",
        weight: isSelected ? 2.5 : 1.5,
        fillColor: color,
        fillOpacity: 0.92,
      });

      marker.bindPopup(buildPopupHtml(loc), { maxWidth: 280 });
      marker.on("click", () => {
        onSelectLocation(loc.id);
      });
      marker.addTo(group);
      markersByIdRef.current.set(loc.id, marker);
    });
  }, [locations, selectedId, onSelectLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;

    const target = locations.find((l) => l.id === selectedId);
    const marker = markersByIdRef.current.get(selectedId);
    if (target && marker) {
      map.flyTo([target.latitude, target.longitude], 12, {
        duration: 0.55,
      });
      marker.openPopup();
    }
  }, [selectedId, locations]);

  return (
    <div
      ref={containerRef}
      aria-label="Peta interaktif prediksi banjir Surabaya dan Sidoarjo"
      className="w-full h-[380px] sm:h-[480px] lg:h-[540px]"
    />
  );
}
