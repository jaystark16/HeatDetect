import { useMemo, useState } from "react";

import { downloadCsv, downloadGeoJson } from "../csv";
import { googleMapsUrl, peopleText, placeLabel, plainCoordinates, worldviewUrl } from "../maps";
import type { MapMark } from "../types";
import MapsLink from "./MapsLink";
import { formatAge } from "./ProvenanceBar";

interface Props {
  /** Every location; null until loaded. */
  marks: MapMark[] | null;
  onShow: (mark: MapMark) => void;
}

const HOUR_MS = 3_600_000;

export type AlertFilter = "all" | "24h" | "72h";

export type PriorityLevel = "P1" | "P2" | "P3";

export interface PriorityVerdict {
  level: PriorityLevel;
  label: string;
  rule: string;
}

function hoursSince(iso: string, now: number): number {
  return Math.max(0, (now - Date.parse(iso)) / HOUR_MS);
}

/**
 * Named priority levels from one stated rule: how recently the heat was seen.
 * The list is already ordered by people nearby, so a level adds only how
 * current an alert is. Peak FRP is left out on purpose: it is the highest value
 * in the whole window, possibly weeks old, and says nothing about now.
 */
export function alertPriority(mark: MapMark, now = Date.now()): PriorityVerdict {
  const hours = hoursSince(mark.last_seen, now);
  const ago = `seen ${formatAge(hours)} ago`;
  if (hours <= 24) return { level: "P1", label: "P1 · last 24 h", rule: `Seen in the last 24 hours (${ago})` };
  if (hours <= 72) return { level: "P2", label: "P2 · last 3 days", rule: `Seen in the last 3 days (${ago})` };
  return { level: "P3", label: "P3 · older", rule: `Not seen in the last 3 days (${ago})` };
}

/**
 * What needs a second look: every possible industrial fire (a persistent
 * industrial source running well above its own baseline; rules only, the model
 * never raises one). Ranked by the people within 5 km, so an excursion beside a
 * town comes before one on an empty hillside; places outside the population
 * data come last, never as if nobody lived there.
 */
export function rankAlerts(marks: MapMark[]): MapMark[] {
  return marks
    .filter((m) => m.label === "industrial_fire")
    .sort(
      (a, b) =>
        (b.population_5km ?? -1) - (a.population_5km ?? -1) ||
        Date.parse(b.last_seen) - Date.parse(a.last_seen),
    );
}

/** A plain-text brief for handing an alert on: what was measured, and what to check. */
export function generateAlertBrief(mark: MapMark, now = Date.now()): string {
  const priority = alertPriority(mark, now);
  const imagery = worldviewUrl(mark.latitude, mark.longitude, mark.last_seen);
  return [
    `# HeatDetect alert brief: possible industrial fire`,
    `Generated: ${new Date(now).toISOString()}`,
    ``,
    `## Location`,
    `- Coordinates: ${plainCoordinates(mark.latitude, mark.longitude)}`,
    `- State or country: ${placeLabel(mark) ?? "outside the boundary data"}`,
    `- Google Maps: ${googleMapsUrl(mark.latitude, mark.longitude) ?? "unavailable"}`,
    `- NASA Worldview on ${mark.last_seen.slice(0, 10)}, fire detections over true colour: ${imagery ?? "unavailable"}`,
    ``,
    `## What was measured`,
    `- Class: possible industrial fire, a persistent industrial source running well above its own usual level (decided by rules, not a model)`,
    `- Priority: ${priority.label} (${priority.rule})`,
    `- People nearby: ${peopleText(mark)} (WorldPop 2020 estimate)`,
    `- Recurrence: ${mark.distinct_days} distinct days, ${mark.observation_count} satellite passes`,
    `- Highest fire radiative power in the window: ${mark.frp_mw.toFixed(2)} MW`,
    `- Last detected: ${mark.last_seen} (${formatAge(hoursSince(mark.last_seen, now))} ago)`,
    ``,
    `## Checks before acting`,
    `1. [ ] Look at the Worldview imagery for that day: smoke by day, or heat at the plant at night.`,
    `2. [ ] Contact the plant's control room or safety officer.`,
    `3. [ ] If a fire is confirmed and threatens people nearby, inform the District Emergency Operations Centre or the district disaster management authority.`,
    `4. [ ] Open the location in HeatDetect to see how often this site runs hot and how far above its usual level it went.`,
    ``,
    `A satellite thermal anomaly is evidence of unusual heat, not proof of a fire or accident.`,
  ].join("\n");
}

function downloadBrief(mark: MapMark): void {
  const blob = new Blob([generateAlertBrief(mark)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `heatdetect-alert-${mark.latitude.toFixed(3)}-${mark.longitude.toFixed(3)}.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AlertsPanel({ marks, onShow }: Props) {
  const alerts = useMemo(() => (marks ? rankAlerts(marks) : []), [marks]);
  const [filter, setFilter] = useState<AlertFilter>("all");
  const [openChecksId, setOpenChecksId] = useState<string | null>(null);

  const now = Date.now();
  const within = (m: MapMark, hours: number) => hoursSince(m.last_seen, now) <= hours;
  const lastDay = alerts.filter((m) => within(m, 24));
  const lastThreeDays = alerts.filter((m) => within(m, 72));
  const shown = filter === "24h" ? lastDay : filter === "72h" ? lastThreeDays : alerts;

  if (!marks) return <p className="alerts__note">Loading locations…</p>;

  return (
    <div className="alerts">
      <p className="alerts__intro">
        <strong>{alerts.length.toLocaleString()} possible industrial fires</strong>: known industrial sites
        running well above their own usual level. Ranked by the people within 5 km (WorldPop 2020 estimate).
        A thermal anomaly is evidence of unusual heat, not proof of a fire or accident.
      </p>

      {alerts.length > 0 && (
        <>
          <div className="alerts__toolbar">
            <div className="alerts__filters" role="group" aria-label="Filter alerts by when they were last seen">
              <button
                type="button"
                className={`alerts__filter-btn ${filter === "all" ? "is-active" : ""}`}
                onClick={() => setFilter("all")}
              >
                All ({alerts.length})
              </button>
              <button
                type="button"
                className={`alerts__filter-btn alerts__filter-btn--p1 ${filter === "24h" ? "is-active" : ""}`}
                onClick={() => setFilter("24h")}
              >
                Last 24 h ({lastDay.length})
              </button>
              <button
                type="button"
                className={`alerts__filter-btn ${filter === "72h" ? "is-active" : ""}`}
                onClick={() => setFilter("72h")}
              >
                Last 3 days ({lastThreeDays.length})
              </button>
            </div>

            <div className="alerts__exports">
              <button
                type="button"
                className="turn__show"
                title="Download these alerts as CSV"
                onClick={() => downloadCsv(shown, `heatdetect-alerts-${new Date().toISOString().slice(0, 10)}.csv`)}
              >
                CSV
              </button>
              <button
                type="button"
                className="turn__show"
                title="Download these alerts as GeoJSON for QGIS or ArcGIS"
                onClick={() =>
                  downloadGeoJson(shown, `heatdetect-alerts-${new Date().toISOString().slice(0, 10)}.geojson`)
                }
              >
                GeoJSON
              </button>
            </div>
          </div>

          <p className="turn__meta alerts__sort-note">
            Ranked by people within 5 km · Checks lists what to verify before acting
          </p>
        </>
      )}

      {shown.length === 0 ? (
        <p className="alerts__empty">No alerts were seen in that period.</p>
      ) : (
        <ol className="turn__items alerts__list">
          {shown.map((m) => {
            const priority = alertPriority(m, now);
            const checksOpen = openChecksId === m.id;
            const imagery = worldviewUrl(m.latitude, m.longitude, m.last_seen);

            return (
              <li key={m.id} className="alerts__item">
                <span className={`dot dot--${m.label}`} aria-hidden="true" />
                <span className="turn__line">
                  <div className="alerts__line-head">
                    <span className="turn__coords">{plainCoordinates(m.latitude, m.longitude)}</span>
                    {placeLabel(m) ? ` · ${placeLabel(m)}` : ""}
                    <span
                      className={`priority-badge priority-badge--${priority.level.toLowerCase()}`}
                      title={priority.rule}
                    >
                      {priority.label}
                    </span>
                  </div>

                  <div className="alerts__line-sub">
                    {m.population_5km !== null ? <b>{peopleText(m)}</b> : <span>{peopleText(m)}</span>}
                    {" · "}
                    {m.distinct_days} {m.distinct_days === 1 ? "day" : "days"} · peak in window {m.frp_mw.toFixed(1)}{" "}
                    MW · seen {formatAge(hoursSince(m.last_seen, now))} ago
                    {within(m, 24) && <span className="alerts__recent">last 24 h</span>}
                  </div>

                  {checksOpen && (
                    <div className="sop-card">
                      <div className="sop-card__title">Checks before acting</div>
                      <ol className="sop-card__steps">
                        <li>
                          <strong>Imagery:</strong> look for smoke by day or heat at the plant at night in{" "}
                          {imagery ? (
                            <a href={imagery} target="_blank" rel="noreferrer noopener" className="sop-card__link">
                              NASA Worldview on {m.last_seen.slice(0, 10)}
                            </a>
                          ) : (
                            "NASA Worldview"
                          )}
                          .
                        </li>
                        <li>
                          <strong>The plant:</strong> contact its control room or safety officer.
                        </li>
                        <li>
                          <strong>People nearby:</strong> if a fire is confirmed and threatens them ({peopleText(m)}),
                          inform the District Emergency Operations Centre or the district disaster management
                          authority.
                        </li>
                        <li>
                          <strong>History:</strong> open the location to see how often this site runs hot and how far
                          above its usual level it went.
                        </li>
                      </ol>
                      <div className="sop-card__actions">
                        <button type="button" className="sop-card__brief-btn" onClick={() => downloadBrief(m)}>
                          Download brief (.md)
                        </button>
                      </div>
                    </div>
                  )}
                </span>
                <span className="turn__actions">
                  <button type="button" className="turn__show" onClick={() => onShow(m)}>
                    Show
                  </button>
                  <button
                    type="button"
                    className={`turn__show ${checksOpen ? "is-active" : ""}`}
                    onClick={() => setOpenChecksId(checksOpen ? null : m.id)}
                    title="What to verify before acting on this alert"
                  >
                    {checksOpen ? "Close" : "Checks"}
                  </button>
                  <MapsLink latitude={m.latitude} longitude={m.longitude} />
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
