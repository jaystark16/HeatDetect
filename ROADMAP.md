# HeatDetect — roadmap

The team plan's MVP build order (PDF §12) and what is built against it, as of 2026-10-08.

## Plan phases

| # | Phase (plan) | Status | Notes |
|---|---|---|---|
| 1 | React/Leaflet map + sample data | ✅ 2026-09-18 | Sample data later deleted as fabricated; Leaflet replaced by MapLibre 2026-10-07 |
| 2 | FastAPI + PostgreSQL/PostGIS | ✅ changed | SQLite by default; Postgres path dialect-tested, never run live; no PostGIS by decision |
| 3 | Real FIRMS ingestion | ✅ 2026-09-18 | 60-day keyed backfill 2026-09-23; 3-hourly rebuild 2026-10-06 |
| 4 | OSM / industrial context | ✅ | 54 cached tiles; 84% of locations surveyed |
| 5 | Persistence calculation | ✅ | Window-relative thresholds since 2026-09-23 |
| 6 | ML classifier | ✅ | RandomForest `no_coords`; `industrial_fire` suppressed |
| 7 | AI explanation + confidence | ✅ | Template evidence; rule verdicts carry no probability by design; Ask tab 2026-10-07 |
| 8 | Polish, alerts, export, deployment | 🟡 partial | Pages live; see open items |

## Plan features (PDF §5) not yet built

As far as `frontend/src` shows on 2026-10-08:

- **Alert panel.** Built, in review 2026-12-25: the Alerts tab lists every possible industrial
  fire, ranked by people within 5 km, with levels by how recently it was seen.
- **Export.** Built, in review 2026-12-25: CSV and GeoJSON of the feed or the alerts, and a
  text brief per alert.
- **Filters by class and industrial type.** The map legend can isolate one
  class at a time (single-select), which is not a multi-class filter. The filter panel has time window, persistence (days) and FRP, but no
  industrial-type filter.

## Open engineering items

- [ ] Gemini on the public site. Since 2026-10-23 the Ask tab answers through the
      Cloudflare proxy with Ollama models; Gemini needs the owner to add `GEMINI_API_KEY`.
- [ ] Decide on hosting the backend on Render. If hosting it, connect the Blueprint, set
      `API_BASE_URL`, and check that the API fits in 512 MiB with the 7.45 MiB model.
- [x] Fix the README "no LLM in this system" line (2026-10-24).
- [x] Fix the 2.4 MiB model-size comments in `.gitignore` / `render.yaml` (it is 7.45 MiB).
- [ ] Consider trimming the model artifact (`n_estimators`, compression).
- [ ] Add rate limiting before any public API deployment.
- [ ] Authenticate any write endpoint (e.g. the plan's `POST /api/classify`) before it ships.

## Ideas from other SIH26162 entries (2026-10-24), for later

Adopted in the form that keeps our rule: every value computed from ingested data.

1. **Operator view for each alert.** Built, in review 2026-12-25 ("Checks" on each alert,
   and a downloadable brief). A plain-language summary, fixed next steps worded as
   checks (look at recent imagery, contact the plant, inform the district emergency
   operations centre), the roles to notify, and a link through to the full evidence.
2. **"Why this class" checklist.** Built, in review 2026-12-25 ("How this was decided").
   Each rule criterion (distance to industry, days seen,
   heat against its own median) shown as met or not, with its numbers. The rule engine
   already records these; this is our honest stand-in for SHAP charts.
3. **Named priority levels.** Built, in review 2026-12-25, by recency alone: the list is
   already ranked by people nearby, and every possible industrial fire passed a 10,000-people
   mark. A few levels set by stated rules, each showing the rule that set it. No percentages,
   no decimals.
4. **Charts page.** Class counts, heat output, days seen, and heat against distance to
   industry, all from numbers already in the snapshot.
5. **Crop vs forest fires.** Split "probable vegetation fire" by a land-cover map (for
   example ESA WorldCover), deterministically. Needs a download approval first.
6. **A page per named plant.** Pick a facility and see every location around it, with its
   history.
7. **Health panel.** Last build, data window, rows returned per satellite product, and
   whether the Ask tab's proxy answers.
8. **Pitch material.** Slides telling "hotspot → context → history → verdict → why", and a
   three-minute video following one hotspot from detection to evidence.

Not adopted, because each claims more than the data supports: a model probability shown
as "confidence"; risk scores with decimals or hand-set weights; a prediction sandbox on
made-up inputs (unless every output says "hypothetical"); image models (YOLO, CNN), which
have no labelled data here (ΔNBR was rejected here too, but it has usable data after all:
see the literature ideas below); "guaranteed" or "verified" wording; dropping heat at
sea, which near oil fields is consistent with platform flaring; industrial buffers wider
than 5 km, when real sources measured 0.5–3 km from the nearest mapped feature.

## Ideas from the literature (2026-10-28), for later

From the papers reviewed on 2026-10-28 (two fire-risk models and a wildfire dashboard);
reviews and measurements in `docs/findings/2026-10-28-fire-risk-papers.md`. None of their
numbers hold up, so only the ideas are taken.

1. **Vegetation before "probable vegetation fire".** 89% of `natural_fire` locations have land
   cover `unknown`. Require a vegetated share from a 10 m land-cover map (ESA WorldCover 2021,
   or the annual Esri / Impact Observatory map) before the label; this also covers idea 5 above
   and the offshore heat off Mumbai. Needs a download approval.
2. **Dryness before each detection.** Part of the weather work (ERA5 via Open-Meteo): rain,
   humidity and soil moisture, possibly combined into the Fire Weather Index.
3. **Burn scar before and after.** Compare Sentinel-2 NBR over a location before and after its
   first detection; a fresh scar is positive evidence for `natural_fire`. Sentinel-2 L2A is
   free on AWS without an account, and 27 of 30 sampled `natural_fire` locations have a scene
   under 40% cloud within 15 days on both sides (cloud measured per scene, so an upper bound).
4. **Permutation importance.** `app/train.py` records impurity importances; permutation
   importance over the spatial folds would measure reliance on proximity more fairly.
5. **NASA's Static Thermal Anomalies mask** (FIRMS, since 2025). Done as far as it can go: the
   mask is "not available for distribution", so there's no full cross-check. On 2026-10-28 it
   covered 14 of our 15 top plant locations and none of the 10 mining ones
   (`docs/findings/2026-10-28-firms-static-thermal-anomalies.md`).
6. **Slope.** Only if 1 to 3 help; needs a DEM.

Not adopted: a geostationary fire feed (Himawari and FY-4A were measured missing most fires as
small as ours; ISRO's INSAT product targets large forest fires), risk levels from probability
cut-offs or natural breaks, expert-weighted factors or hand-set fire-behaviour points, PCA as a
ranking of importance, random point splits, yearly weather averages in place of the weather on
the day, YOLO on true-colour images, and NBR from a single image.

## Owner's idea (2026-11-01): a section for where fire accidents are likely

Seen on the live map: a location labelled as a vegetation fire right next to an industrial
area. The owner's reasoning: heat from industrial areas affects the temperatures around them,
so heat near industry is not by itself a fire risk, while fire accidents are more likely where
the heat is actually produced, at extreme temperatures. Proposed: a section that ranks the
places where fire accidents are most likely, giving priority to locations where the heat is
the source itself and at its most extreme, and less to heat that only reflects its
surroundings.

To work out before building:
- A satellite fire detection flags a pixel whose ~4 µm radiance looks like fire; warm air or
  ground around a plant doesn't trigger one. Heat detected beside a plant is more likely the
  plant's own heat landing in a neighbouring pixel (geolocation error, sensor blur, pixels
  that grow toward the swath edge), a facility missing from OpenStreetMap, or a real fire
  next to it. Our rules never call a location within 5 km of a mapped industrial feature a
  vegetation fire, so the industry there is either unmapped or the label came from the model.
  The location's coordinates would settle which.
- "Extreme heat at the source": FRP, brightness and FRP against a location's own usual level
  are already measured. Which combination points to an accident is a question for the
  research brief, `docs/research/2026-11-01-research-prompt.md`.

## Phase 2 ideas from the plan, deliberately parked

- An image/CNN model on patches around hotspots. Blocked: no reliable labelled image dataset.
- Weather context for ambiguous cases. The plan marks it optional. Since approved as our
  weather phase (ERA5 via Open-Meteo, see `CONTEXT.md`); not started, nothing ingested.
