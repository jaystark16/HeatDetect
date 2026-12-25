/**
 * Locations as CSV, for "give me all of them". Built from the data's own
 * values, never from model text; each row carries its Google Maps link.
 */

import { CLASS_STYLES } from "./classes";
import { googleMapsUrl } from "./maps";
import type { MapMark } from "./types";

const HEADER = [
  "latitude",
  "longitude",
  "class",
  "state_or_ut",
  "country",
  "near_other_region",
  "distinct_days",
  "peak_frp_mw",
  "satellite_passes",
  "people_within_5km_2020",
  "last_seen_utc",
  "google_maps",
];

/** RFC 4180 quoting: wrap in quotes when needed, double any quote inside. */
function cell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function locationsCsv(marks: MapMark[]): string {
  const rows = marks.map((m) =>
    [
      m.latitude.toFixed(5),
      m.longitude.toFixed(5),
      CLASS_STYLES[m.label].shortLabel,
      m.region,
      m.country,
      m.region_alternatives.join("; "),
      m.distinct_days,
      m.frp_mw.toFixed(2),
      m.observation_count,
      m.population_5km,
      m.last_seen,
      googleMapsUrl(m.latitude, m.longitude),
    ]
      .map(cell)
      .join(","),
  );
  return [HEADER.join(","), ...rows].join("\r\n") + "\r\n";
}

/** Hands the visitor the file; nothing leaves the browser. */
export function downloadCsv(marks: MapMark[], name: string): void {
  // The byte-order mark makes Excel read the file as UTF-8.
  const blob = new Blob(["\uFEFF", locationsCsv(marks)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Locations as RFC 7946 GeoJSON FeatureCollection for GIS software (QGIS, ArcGIS). */
export function locationsGeoJson(marks: MapMark[]): string {
  const collection = {
    type: "FeatureCollection",
    features: marks.map((m) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [Number(m.longitude.toFixed(5)), Number(m.latitude.toFixed(5))],
      },
      properties: {
        id: m.id,
        cell_id: m.cell_id,
        label: m.label,
        class_name: CLASS_STYLES[m.label].shortLabel,
        peak_frp_mw: Number(m.frp_mw.toFixed(2)),
        distinct_days: m.distinct_days,
        satellite_passes: m.observation_count,
        people_within_5km_2020: m.population_5km,
        state_or_ut: m.region,
        country: m.country,
        near_other_region: m.region_alternatives.join("; "),
        last_seen_utc: m.last_seen,
        google_maps: googleMapsUrl(m.latitude, m.longitude),
      },
    })),
  };
  return JSON.stringify(collection, null, 2);
}

/** Downloads the locations as a standard .geojson file. */
export function downloadGeoJson(marks: MapMark[], name: string): void {
  const blob = new Blob([locationsGeoJson(marks)], { type: "application/geo+json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

