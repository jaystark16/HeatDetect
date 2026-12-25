import { describe, expect, it } from "vitest";

import type { MapMark } from "../types";
import { alertPriority, generateAlertBrief, rankAlerts } from "./AlertsPanel";

const mark = (id: string, over: Partial<MapMark>): MapMark => ({
  id,
  cell_id: id,
  latitude: 23.7,
  longitude: 86.4,
  label: "industrial_fire",
  distinct_days: 30,
  frp_mw: 12,
  observation_count: 90,
  last_seen: "2026-10-24T06:00:00Z",
  region: "Jharkhand",
  country: "India",
  region_alternatives: [],
  population_5km: 1000,
  ...over,
});

describe("the alerts list", () => {
  it("holds only possible industrial fires", () => {
    const out = rankAlerts([
      mark("a", {}),
      mark("b", { label: "persistent_industrial" }),
      mark("c", { label: "natural_fire" }),
      mark("d", { label: "unknown" }),
    ]);
    expect(out.map((m) => m.id)).toEqual(["a"]);
  });

  it("puts the most people nearby first", () => {
    const out = rankAlerts([
      mark("few", { population_5km: 4_300 }),
      mark("city", { population_5km: 1_082_922 }),
      mark("town", { population_5km: 110_956 }),
    ]);
    expect(out.map((m) => m.id)).toEqual(["city", "town", "few"]);
  });

  it("ranks places outside the population data last, never as if nobody lived there", () => {
    const out = rankAlerts([
      mark("uncovered", { population_5km: null, country: "China", region: null }),
      mark("empty", { population_5km: 0 }),
      mark("some", { population_5km: 50 }),
    ]);
    expect(out.map((m) => m.id)).toEqual(["some", "empty", "uncovered"]);
  });

  it("breaks a tie by the most recently seen", () => {
    const out = rankAlerts([
      mark("older", { last_seen: "2026-10-20T06:00:00Z" }),
      mark("newer", { last_seen: "2026-10-24T06:00:00Z" }),
    ]);
    expect(out.map((m) => m.id)).toEqual(["newer", "older"]);
  });
});

describe("alert priority", () => {
  const now = Date.parse("2026-10-24T12:00:00Z");

  it("sets the level by how recently the heat was seen, and says so", () => {
    const today = alertPriority(mark("a", { last_seen: "2026-10-24T06:00:00Z" }), now);
    const thisWeek = alertPriority(mark("b", { last_seen: "2026-10-22T12:00:00Z" }), now);
    const older = alertPriority(mark("c", { last_seen: "2026-10-10T12:00:00Z" }), now);
    expect([today.level, thisWeek.level, older.level]).toEqual(["P1", "P2", "P3"]);
    expect(today.rule).toContain("last 24 hours");
  });

  it("is not raised by a weeks-old peak or by a population mark nearly everywhere passes", () => {
    const quietNow = mark("q", { last_seen: "2026-10-10T12:00:00Z", frp_mw: 65, population_5km: 1_082_922 });
    expect(alertPriority(quietNow, now).level).toBe("P3");
  });
});

describe("alert brief", () => {
  const now = Date.parse("2026-10-24T12:00:00Z");

  it("links NASA imagery on the day of the detection, not today", () => {
    const brief = generateAlertBrief(mark("m", { last_seen: "2026-10-20T08:00:00Z" }), now);
    expect(brief).toContain("&t=2026-10-20-T00%3A00%3A00Z");
    expect(brief).toContain("23.70000, 86.40000");
  });

  it("stays hedged: possible, not confirmed, and no incident wording", () => {
    const brief = generateAlertBrief(mark("m", {}), now);
    expect(brief).toContain("possible industrial fire");
    expect(brief).toContain("not proof of a fire or accident");
    expect(brief.toLowerCase()).not.toContain("incident");
    expect(brief.toLowerCase()).not.toContain("confirmed industrial fire");
  });

  it("tells a missing population figure apart from an empty place", () => {
    const covered = generateAlertBrief(mark("m", { population_5km: null }), now);
    const uncovered = generateAlertBrief(mark("m", { population_5km: null, country: "China", region: null }), now);
    expect(covered).toContain("people nearby not computed in this build");
    expect(uncovered).toContain("outside the population data");
  });
});

