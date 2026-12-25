"""People within 5 km: the summing, coverage rules, download checks, real totals."""

from __future__ import annotations

import dataclasses
import math

import httpx
import numpy as np
import pytest

from app import population as pop
from app.evidence import build_evidence
from app.labels import assign_label
from tests.conftest import make_context, make_stats

# UN World Population Prospects 2019, 2020 totals: what WorldPop's UN-adjusted
# rasters are scaled to. A wrong decode would not land on these.
UN_2020 = {
    "India": 1_380_004_385,
    "Pakistan": 220_892_340,
    "Bangladesh": 164_689_383,
    "Myanmar": 54_409_800,
    "Nepal": 29_136_808,
    "Sri Lanka": 21_413_249,
    "Bhutan": 771_608,
}


def _uniform(per_pixel: float = 1.0, size: int = 200) -> pop.Raster:
    people = np.full((size, size), per_pixel)
    return pop.Raster("Test", west=80.0, north=22.0, pixel=1 / 120, people=people)


def _haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    return 2 * r * math.asin(math.sqrt(math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))


def test_the_sum_counts_the_pixels_whose_centres_are_within_5_km():
    r = _uniform()
    lat, lon = 21.2, 80.8
    # Independent count with a different distance formula.
    rows, cols = r.people.shape
    expected = sum(
        1
        for i in range(rows)
        for j in range(cols)
        if _haversine_km(lat, lon, r.north - (i + 0.5) * r.pixel, r.west + (j + 0.5) * r.pixel) <= 5.0
    )
    assert pop.people_within(r, lat, lon) == pytest.approx(expected, rel=0.01)
    # About the circle's area over a pixel's: pi * 25 / (0.926 * 0.865) km^2.
    assert 85 < expected < 115


def test_pixels_without_data_add_nothing():
    r = _uniform()
    half = r.people.copy()
    half[:, : half.shape[1] // 2] = np.nan
    masked = pop.Raster("Test", r.west, r.north, r.pixel, half)
    lat, lon = 21.2, r.west + (half.shape[1] // 2) * r.pixel  # on the edge of the masked half
    full = pop.people_within(r, lat, lon)
    assert pop.people_within(masked, lat, lon) == pytest.approx(full / 2, rel=0.1)


def test_a_place_outside_coverage_gets_no_figure_and_needs_no_files(tmp_path):
    # No rasters in tmp_path: uncovered or offshore places must not need them.
    assert pop.exposure([(28.39, 97.01, "China"), (19.37, 71.35, None)], tmp_path) == [None, None]


def test_a_covered_place_without_the_files_fails_loudly(tmp_path):
    pop.load.cache_clear()
    with pytest.raises(pop.PopulationUnavailable, match="missing or altered"):
        pop.exposure([(21.0, 80.0, "India")], tmp_path)
    pop.load.cache_clear()


def test_a_download_that_does_not_match_its_checksum_is_refused(tmp_path):
    transport = httpx.MockTransport(lambda request: httpx.Response(200, content=b"not the WorldPop file"))
    with pytest.raises(pop.PopulationUnavailable, match="checksum"):
        pop.fetch(tmp_path, transport=transport)
    assert not any(tmp_path.glob("*.tif")) and not any(tmp_path.glob("*.part"))


def _population_lines(people: int | None) -> list[str]:
    stats, context = make_stats(), dataclasses.replace(make_context(), population_5km=people)
    items = build_evidence(stats, context, assign_label(stats, context))
    return [i.statement for i in items if i.dataset_id == "worldpop_2020"]


@pytest.mark.parametrize(
    "people,expected",
    [
        (1_082_922, "About 1.1 million people lived within 5 km in 2020 (WorldPop estimate)."),
        (110_956, "About 111,000 people lived within 5 km in 2020 (WorldPop estimate)."),
        (4_321, "About 4,300 people lived within 5 km in 2020 (WorldPop estimate)."),
        (0, "WorldPop estimates no residents within 5 km in 2020."),
    ],
)
def test_the_evidence_sentence_rounds_the_estimate(people, expected):
    assert _population_lines(people) == [expected]


def test_no_figure_means_no_sentence_never_zero():
    assert _population_lines(None) == []


DATA = pop.DATA_DIR


@pytest.mark.skipif(bool(pop.missing(DATA)), reason="WorldPop rasters not fetched (python -m app.pipeline population --fetch)")
def test_decoded_country_totals_match_the_un_estimates():
    pop.load.cache_clear()
    rasters = pop.load(DATA)
    for country, expected in UN_2020.items():
        total = float(np.nansum(rasters[country].people))
        # float32 storage: Bhutan sums to 771,612 against 771,608 (0.0005%).
        assert total == pytest.approx(expected, rel=1e-5), country


@pytest.mark.skipif(bool(pop.missing(DATA)), reason="WorldPop rasters not fetched")
def test_real_places_are_in_the_right_order_of_magnitude():
    mumbai, leh = pop.exposure([(19.0760, 72.8777, "India"), (34.1526, 77.5771, "India")], DATA)
    assert mumbai is not None and leh is not None
    assert mumbai > 1_000_000 and leh < 50_000
