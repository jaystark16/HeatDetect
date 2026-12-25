"""How many people live near each location: WorldPop 2020, 1 km.

A possible industrial fire next to a city matters more than one in an empty
hillside, so the alerts list is ranked by the people within EXPOSURE_RADIUS_KM.
The counts are WorldPop's modelled 2020 estimates (UN-adjusted), not a census
of who is there today, and they are reported as estimates.

The rasters are not committed (about 30 MB). `fetch` downloads them once into
DATA_DIR and checks each against the SHA-256 recorded below; CI caches them. A
location outside the covered countries gets no figure ("not covered"), never 0:
a missing raster is not an empty place. People across a border into an
uncovered country (China, Afghanistan) are not counted.

Verified 2026-10-24: the decoded country totals match the UN 2020 estimates the
rasters are adjusted to (India 1,380,004,352 against 1,380,004,385; the gap is
float rounding).
"""

from __future__ import annotations

import hashlib
import logging
import math
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Sequence

import httpx
import numpy as np

logger = logging.getLogger(__name__)

DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "worldpop"

EXPOSURE_RADIUS_KM = 5.0

BASE_URL = "https://data.worldpop.org/GIS/Population/Global_2000_2020_1km_UNadj/2020"

NODATA = -99999.0


@dataclass(frozen=True)
class Source:
    country: str
    """As `regions.py` names it, so a location's country picks its raster."""
    code: str
    sha256: str
    size: int

    @property
    def filename(self) -> str:
        return f"{self.code.lower()}_ppp_2020_1km_Aggregated_UNadj.tif"

    @property
    def url(self) -> str:
        return f"{BASE_URL}/{self.code}/{self.filename}"


# Downloaded and checked 2026-10-24. China and Afghanistan are left out: their
# files are large and few locations fall there.
SOURCES: tuple[Source, ...] = (
    Source("India", "IND", "27d08e3eabf59f63a2147901c25c046d584c3295f9ceb4c4cf08a902a5bec911", 18_313_124),
    Source("Pakistan", "PAK", "ee85051c750fa15958393fededf2a29d8750aea00cda86199d911507852b1aec", 5_316_386),
    Source("Myanmar", "MMR", "c0f8c9018dc24392fd57339cce25f5b19c281f7e9001d9dee8d7f75d25be779a", 3_893_890),
    Source("Nepal", "NPL", "7c5cdb352fe78afc82341f16fabb3fbe2a7bb18f1fb94116926b58617ec70d93", 888_049),
    Source("Bangladesh", "BGD", "c7b0c3afd11c93fc7ef7145854d007f8b400dcb98ae23f5dbc67c700e0919c36", 843_773),
    Source("Sri Lanka", "LKA", "61262f6cc81315435f849a89afe8ac54e9d596889583e73c37ef5c3c410506d4", 373_080),
    Source("Bhutan", "BTN", "1c4c1cc575386909a6b886c19ea1be39277406725ebe074604758a63dc250dc1", 237_103),
)

COVERED = frozenset(s.country for s in SOURCES)


class PopulationUnavailable(RuntimeError):
    """A raster is missing or does not match its recorded checksum."""


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def missing(directory: Path = DATA_DIR) -> list[Source]:
    """Sources not present, or present but not the file that was checked."""
    return [
        s
        for s in SOURCES
        if not (directory / s.filename).exists() or _sha256(directory / s.filename) != s.sha256
    ]


def fetch(directory: Path = DATA_DIR, transport: httpx.BaseTransport | None = None) -> int:
    """Download what is missing; raise if any file does not match its checksum."""
    directory.mkdir(parents=True, exist_ok=True)
    todo = missing(directory)
    with httpx.Client(timeout=httpx.Timeout(300.0), follow_redirects=True, transport=transport) as client:
        for s in todo:
            target = directory / s.filename
            partial = target.with_suffix(".part")
            with client.stream("GET", s.url) as response:
                response.raise_for_status()
                with partial.open("wb") as fh:
                    for chunk in response.iter_bytes():
                        fh.write(chunk)
            got = _sha256(partial)
            if got != s.sha256:
                partial.unlink(missing_ok=True)
                raise PopulationUnavailable(f"{s.filename}: checksum {got} is not the checked {s.sha256}")
            partial.replace(target)
            logger.info("population: downloaded %s (%d bytes)", s.filename, s.size)
    return len(todo)


@dataclass(frozen=True)
class Raster:
    country: str
    west: float
    north: float
    pixel: float
    people: np.ndarray
    """float64 people per pixel; NaN where the raster has no data."""


def _read(path: Path) -> Raster:
    from PIL import Image  # imported here so the API never needs it

    Image.MAX_IMAGE_PIXELS = None
    with Image.open(path) as im:
        tags = im.tag_v2
        scale = tags.get(33550)  # ModelPixelScale
        tie = tags.get(33922)  # ModelTiepoint: raster (i, j, k) -> model (x, y, z)
        if not scale or not tie or abs(scale[0] - scale[1]) > 1e-9:
            raise PopulationUnavailable(f"{path.name}: missing or non-square georeferencing")
        people = np.asarray(im, dtype=np.float64)
    people = np.where(people <= NODATA + 1, np.nan, people)
    return Raster("", west=float(tie[3]), north=float(tie[4]), pixel=float(scale[0]), people=people)


@lru_cache(maxsize=1)
def load(directory: Path = DATA_DIR) -> dict[str, Raster]:
    """Every covered country's raster; raises if any is missing or altered."""
    absent = missing(directory)
    if absent:
        raise PopulationUnavailable(
            "WorldPop rasters missing or altered: "
            + ", ".join(s.filename for s in absent)
            + " (run `python -m app.pipeline population --fetch`)"
        )
    out = {}
    for s in SOURCES:
        r = _read(directory / s.filename)
        out[s.country] = Raster(s.country, r.west, r.north, r.pixel, r.people)
    return out


def people_within(raster: Raster, latitude: float, longitude: float, radius_km: float = EXPOSURE_RADIUS_KM) -> float:
    """People in the pixels whose centres lie within `radius_km` of the point."""
    km_per_deg_lat = 111.32
    km_per_deg_lon = 111.32 * math.cos(math.radians(latitude))
    span_rows = math.ceil(radius_km / (raster.pixel * km_per_deg_lat)) + 1
    span_cols = math.ceil(radius_km / (raster.pixel * max(km_per_deg_lon, 1e-6))) + 1
    row = int((raster.north - latitude) / raster.pixel)
    col = int((longitude - raster.west) / raster.pixel)
    r0, r1 = max(0, row - span_rows), min(raster.people.shape[0], row + span_rows + 1)
    c0, c1 = max(0, col - span_cols), min(raster.people.shape[1], col + span_cols + 1)
    if r0 >= r1 or c0 >= c1:
        return 0.0
    rows = np.arange(r0, r1)
    cols = np.arange(c0, c1)
    lat_c = raster.north - (rows + 0.5) * raster.pixel
    lon_c = raster.west + (cols + 0.5) * raster.pixel
    dy = (lat_c - latitude)[:, None] * km_per_deg_lat
    dx = (lon_c - longitude)[None, :] * km_per_deg_lon
    inside = dx * dx + dy * dy <= radius_km * radius_km
    window = raster.people[r0:r1, c0:c1]
    return float(np.nansum(np.where(inside, window, 0.0)))


def exposure(
    points: Sequence[tuple[float, float, str | None]],
    directory: Path = DATA_DIR,
) -> list[int | None]:
    """People within EXPOSURE_RADIUS_KM for each (latitude, longitude, country).

    None for a country without a raster. Within a covered country the point's
    own raster is summed, plus any other covered raster the circle reaches, so
    a town across the India-Nepal border is counted too.
    """
    # Loaded only when needed, so places outside coverage never require the files.
    rasters = load(directory) if any(country in COVERED for _, _, country in points) else {}
    out: list[int | None] = []
    for lat, lon, country in points:
        if country not in COVERED:
            out.append(None)
            continue
        total = sum(people_within(r, lat, lon) for r in rasters.values() if _reaches(r, lat, lon))
        out.append(int(round(total)))
    return out


def _reaches(r: Raster, lat: float, lon: float) -> bool:
    margin = EXPOSURE_RADIUS_KM / 100.0
    south = r.north - r.people.shape[0] * r.pixel
    east = r.west + r.people.shape[1] * r.pixel
    return south - margin <= lat <= r.north + margin and r.west - margin <= lon <= east + margin
