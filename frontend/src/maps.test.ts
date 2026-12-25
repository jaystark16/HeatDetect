import { describe, expect, it } from "vitest";

import { googleMapsUrl, peopleText, plainCoordinates, worldviewUrl } from "./maps";

describe("Google Maps links", () => {
  it("pins the exact coordinates in Google's documented Maps URLs format", () => {
    expect(googleMapsUrl(17.60957, 83.20412)).toBe(
      "https://www.google.com/maps/search/?api=1&query=17.60957%2C83.20412",
    );
  });

  it("keeps the sign for southern and western coordinates", () => {
    expect(googleMapsUrl(-33.8688, -151.2093)).toBe(
      "https://www.google.com/maps/search/?api=1&query=-33.86880%2C-151.20930",
    );
  });

  it("draws no link for coordinates that cannot be a place", () => {
    expect(googleMapsUrl(91, 10)).toBeNull();
    expect(googleMapsUrl(10, 181)).toBeNull();
    expect(googleMapsUrl(Number.NaN, 10)).toBeNull();
  });

  it("writes coordinates in the plain form map searches accept", () => {
    expect(plainCoordinates(17.608, 83.2)).toBe("17.60800, 83.20000");
  });
});

describe("people nearby", () => {
  it("rounds a figure the way the estimate deserves", () => {
    expect(peopleText({ population_5km: 110_956, country: "India" })).toBe("about 111,000 people within 5 km");
  });

  it("keeps zero as zero", () => {
    expect(peopleText({ population_5km: 0, country: "India" })).toBe("0 people within 5 km");
  });

  it("says a covered place without a figure wasn't computed, not that it is empty", () => {
    expect(peopleText({ population_5km: null, country: "Bangladesh" })).toBe("people nearby not computed in this build");
  });

  it("says a place outside WorldPop's countries, or at sea, is outside the data", () => {
    expect(peopleText({ population_5km: null, country: "China" })).toBe("outside the population data");
    expect(peopleText({ population_5km: null, country: null })).toBe("outside the population data");
  });
});

describe("NASA Worldview links", () => {
  it("open on the detection's UTC day, in the hand-check sheet's form", () => {
    expect(worldviewUrl(23.75512, 86.40531, "2026-10-20T19:44:00Z")).toBe(
      "https://worldview.earthdata.nasa.gov/?v=86.1553,23.5051,86.6553,24.0051" +
        "&l=VIIRS_NOAA21_Thermal_Anomalies_375m_All,VIIRS_NOAA20_Thermal_Anomalies_375m_All," +
        "VIIRS_SNPP_Thermal_Anomalies_375m_All,MODIS_Terra_Thermal_Anomalies_All," +
        "MODIS_Aqua_Thermal_Anomalies_All,Reference_Labels_15m,VIIRS_NOAA20_CorrectedReflectance_TrueColor" +
        "&t=2026-10-20-T00%3A00%3A00Z",
    );
  });

  it("draw no link for a time or place that can't be read", () => {
    expect(worldviewUrl(23.7, 86.4, "not a time")).toBeNull();
    expect(worldviewUrl(123, 86.4, "2026-10-20T19:44:00Z")).toBeNull();
  });
});
