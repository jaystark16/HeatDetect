/**
 * Links that open a location in Google Maps.
 *
 * Built only from coordinates in the data, never from model text, in Google's
 * documented Maps URLs format (developers.google.com/maps/documentation/urls):
 * a search for "latitude,longitude" drops a pin on exactly that point. Five
 * decimals is the precision FIRMS reports, about 1 m.
 */

import type { MapMark } from "./types";

function valid(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

/**
 * "Odisha", "Nepal", or "Odisha (near West Bengal)" when another region is
 * within 1.5 km. Null when the location is outside every boundary or the data
 * predates regions; the page then says nothing rather than guess.
 */
export function placeLabel(m: Pick<MapMark, "region" | "country" | "region_alternatives">): string | null {
  const where = m.region ?? m.country;
  if (!where) return null;
  return m.region_alternatives.length ? `${where} (near ${m.region_alternatives.join(", ")})` : where;
}

/** "about 1.1 million", "about 111,000": rounded as the estimate deserves. */
export function peopleLabel(n: number | null): string | null {
  if (n === null) return null;
  if (n >= 1_000_000) return `about ${(n / 1_000_000).toFixed(1)} million`;
  if (n >= 10_000) return `about ${(Math.round(n / 1000) * 1000).toLocaleString("en-US")}`;
  if (n >= 1_000) return `about ${(Math.round(n / 100) * 100).toLocaleString("en-US")}`;
  return n.toLocaleString("en-US");
}

/** The countries the WorldPop rasters cover (`backend/app/population.py`). */
const WORLDPOP_COUNTRIES = new Set([
  "India", "Pakistan", "Bangladesh", "Nepal", "Bhutan", "Sri Lanka", "Myanmar",
]);

/**
 * People within 5 km, or why there is no figure. Outside WorldPop's countries
 * there is none by design; a covered place without one means this build didn't
 * compute it (WorldPop unreachable, say), which must not read as "nobody here".
 */
export function peopleText(m: Pick<MapMark, "population_5km" | "country">): string {
  const label = peopleLabel(m.population_5km);
  if (label) return `${label} people within 5 km`;
  if (m.country && WORLDPOP_COUNTRIES.has(m.country)) return "people nearby not computed in this build";
  return "outside the population data";
}

// The satellites' fire detections over true colour, as on the hand-check sheet
// (`backend/app/validation.py`, FIRE_LAYERS).
const WORLDVIEW_LAYERS = [
  "VIIRS_NOAA21_Thermal_Anomalies_375m_All",
  "VIIRS_NOAA20_Thermal_Anomalies_375m_All",
  "VIIRS_SNPP_Thermal_Anomalies_375m_All",
  "MODIS_Terra_Thermal_Anomalies_All",
  "MODIS_Aqua_Thermal_Anomalies_All",
  "Reference_Labels_15m",
  "VIIRS_NOAA20_CorrectedReflectance_TrueColor",
];

/**
 * NASA Worldview on the UTC day of `isoTime`, framed about 25 km around the
 * point. Without the day it would open on today, not on the detection. A frame
 * much smaller than 0.5° makes Worldview open on the whole globe (tested
 * 2026-10-24).
 */
export function worldviewUrl(latitude: number, longitude: number, isoTime: string): string | null {
  const day = isoTime.slice(0, 10);
  if (!valid(latitude, longitude) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const view = [longitude - 0.25, latitude - 0.25, longitude + 0.25, latitude + 0.25]
    .map((v) => v.toFixed(4))
    .join(",");
  return `https://worldview.earthdata.nasa.gov/?v=${view}&l=${WORLDVIEW_LAYERS.join(",")}&t=${day}-T00%3A00%3A00Z`;
}

/** "17.60957, 83.20412": the form Google Maps accepts when pasted. */
export function plainCoordinates(latitude: number, longitude: number): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

/** Null for coordinates that cannot be a place, so no link is drawn at all. */
export function googleMapsUrl(latitude: number, longitude: number): string | null {
  if (!valid(latitude, longitude)) return null;
  const query = encodeURIComponent(plainCoordinates(latitude, longitude).replace(" ", ""));
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}
