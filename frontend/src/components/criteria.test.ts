import { describe, expect, it } from "vitest";

import { formatCriterion } from "./DetailPanel";

// Criteria as backend/app/labels.py and service.py record them, with values of
// the size the live data carries (a 61-day window needs 16 days to persist).

describe("the 'how this was decided' checklist", () => {
  it("calls a location seen on 12 days not persistent, never episodic", () => {
    const line = formatCriterion({
      criterion: "recurrence", passed: false, distinct_days: 12, threshold_days: 16,
      global_window_days: 61, observations: 30,
    });
    expect(line.state).toBe("unmet");
    expect(line.detail).toBe("Not persistent: seen on 12 days; persistent needs 16 of the 61 days of data");
    expect(line.detail.toLowerCase()).not.toContain("episodic");
  });

  it("words a persistent location with its threshold and its passes", () => {
    const line = formatCriterion({
      criterion: "recurrence", passed: true, distinct_days: 30, threshold_days: 19,
      global_window_days: 74, observations: 114,
    });
    expect(line.state).toBe("met");
    expect(line.detail).toBe("Seen on 30 days (persistent needs 19 of the 74 days of data), over 114 satellite passes");
  });

  it("doesn't call heat routine when there is too little history to judge", () => {
    const line = formatCriterion({
      criterion: "upper_excursion", passed: false, median_frp_mw: 1.2, p90_frp_mw: 4.1,
      ratio: 3.42, ratio_threshold: 3, absolute_floor_mw: 5, baseline_usable: false,
    });
    expect(line.state).toBe("neutral");
    expect(line.detail).toContain("Not judged");
    expect(line.detail.toLowerCase()).not.toContain("routine");
  });

  it("states the excursion test with the thresholds the rule recorded", () => {
    const line = formatCriterion({
      criterion: "upper_excursion", passed: false, median_frp_mw: 6.27, p90_frp_mw: 9.9,
      ratio: 1.58, ratio_threshold: 3, absolute_floor_mw: 5, baseline_usable: true,
    });
    expect(line.state).toBe("unmet");
    expect(line.detail).toBe(
      "No marked jump: its 90th-percentile heat 9.9 MW is 1.58× its median 6.3 MW (needs ≥ 3× and ≥ 5 MW)",
    );
  });

  it("doesn't tick unknown land cover as if it were evidence of vegetation", () => {
    const unknown = formatCriterion({ criterion: "vegetation_context", passed: true, land_cover: "unknown" });
    const forest = formatCriterion({ criterion: "vegetation_context", passed: true, land_cover: "forest" });
    expect(unknown.state).toBe("neutral");
    expect(unknown.detail).toContain("not evidence either way");
    expect(forest.state).toBe("met");
  });

  it("words the model's notes in plain language, not raw data", () => {
    const consulted = formatCriterion({
      criterion: "model_consulted", passed: false, top_probability: 0.41, abstain_below: 0.55,
      probabilities: { natural_fire: 0.41, unknown: 0.39 },
    });
    const suppressed = formatCriterion({
      criterion: "model_class_suppressed", passed: false, suppressed_label: "industrial_fire",
      measured_precision: 0, minimum_precision: 0.5,
    });
    expect(consulted.detail).toBe("The model declined: its top probability 0.41 is below 0.55");
    expect(suppressed.detail).toContain('"Possible industrial fire"');
    for (const line of [consulted, suppressed]) {
      expect(line.state).toBe("neutral");
      expect(line.detail).not.toMatch(/[{}]/);
    }
  });

  it("never prints a criterion it doesn't know as raw data", () => {
    const line = formatCriterion({ criterion: "something_new", passed: true, value: 3 });
    expect(line.title).toBe("something new");
    expect(line.detail).not.toMatch(/[{}]/);
  });
});
