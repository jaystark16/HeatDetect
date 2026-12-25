# Research prompt for Claude (Opus, research mode)

Written 2026-11-01 from the repository and the live site, not from memory. Copy everything
below the line into a new Claude conversation. The repository is public, so Claude can also
open the files listed in section 11.

---

## Your role and the task

You are a research partner in satellite remote sensing and applied machine learning for a
student team in India's Smart India Hackathon 2026. We have a working, deployed system,
described in full below. We want you to research and design **new methods** — formulas,
statistical tests, rules or models — that make it more accurate at:

1. telling **industrial fires** (incidents at industrial sites) apart from routine industrial
   heat and from vegetation fires; and
2. finding the places where **real fire accidents are most likely**, so they can be put first.

Work only from what is physically and statistically defensible with data we can actually get.
Where you are unsure, say so. Never invent a number, a dataset or a citation. Cite only sources
you are confident exist, with a DOI or URL, and say plainly when you cannot find support for
something.

## 1. The problem statement

- **Smart India Hackathon 2026, problem SIH26162:** "AI-Based Detection and Classification of
  Industrial Fires and Persistent Thermal Sources". Organisation: NTRO (National Technical
  Research Organisation). Category: Software. Theme: Disaster Management.
- **Expected deliverables:** (1) segregate industrial fires from forest and other natural fires;
  (2) a GIS solution that stores the results and shows them as map overlays.
- **Status:** working system, live at https://jaystark16.github.io/HeatDetect/, code at
  https://github.com/jaystark16/HeatDetect. We are preparing for round 2.

## 2. Principles that bind any method you propose

- **No evidence, no claim.** Every number shown must be computed from ingested data and traceable
  to a named dataset. No invented observations, statistics, facility names, confidences or
  metrics.
- **A thermal anomaly is evidence of unusual heat, not proof of a fire.** User-facing wording
  stays hedged: "possible", "candidate", "consistent with". Never "confirmed".
- **Deterministic code owns facts.** Distances, counts, persistence and thresholds are code, not
  model output. A model only estimates a class where the rules can't decide.
- **Abstain rather than mislead.** "Not classified" is a valid answer. A missing survey is not
  "no industry nearby". A class the model is measurably bad at is suppressed.
- **Failure is loud.** A failed download must never look like "no activity".
- **Observed, derived and inferred stay visibly separate**, in storage, API and UI.
- **Scope claims to what was measured.**

## 3. How the system works today

### 3.1 Data sources

| Source | Detail | Access |
|---|---|---|
| NASA FIRMS active fires, VIIRS on Suomi NPP, NOAA-20, NOAA-21 | 375 m pixels, near real time (about 3 h after the overpass) | Open "South Asia" regional CSVs, 7-day window, no key |
| NASA FIRMS active fires, MODIS Collection 6.1 (Terra, Aqua) | 1 km pixels | Same open archives |
| FIRMS keyed area API | The same products, used for a 60-day backfill in 5-day chunks (48 requests per run) | Needs a free MAP_KEY, which we have |
| OpenStreetMap industrial features | 39,493 named or tagged features (plants, power stations, works, mines, refineries…), fetched by Overpass and cached in 54 one-degree tiles | ODbL, cache committed to the repo |
| OpenStreetMap land-use polygons | 74,955 parcels, used as nearest-centroid land cover | Same cache |
| State and country boundaries | India's official map for states; Natural Earth for neighbours | Committed files; used for labels and search, not classification |
| WorldPop 2020 population | People within 5 km of each location | Built, not yet deployed |

- **Analysis area:** longitude 68–98° E, latitude 6–37.5° N (India and parts of its neighbours).
- **Fields per FIRMS detection.** VIIRS: latitude, longitude, `bright_ti4` (3.74 µm brightness
  temperature, K), `bright_ti5` (11.45 µm, K), `scan` and `track` (pixel size, km), `acq_date`,
  `acq_time` (UTC), `satellite`, `confidence` (low/nominal/high), `frp` (fire radiative power,
  MW), `daynight`. MODIS: `brightness` (~4 µm) and `bright_t31` (11 µm) instead, confidence
  0–100. The near-real-time CSVs carry no "type" field (vegetation / static / offshore).
- **Suomi NPP stops delivering on 2026-11-02.** NOAA-20, NOAA-21 and MODIS continue.

### 3.2 Pipeline

A Python 3.13 command-line pipeline (SQLAlchemy Core over SQLite; Postgres supported but never
run live). GitHub Actions runs it on a schedule every 3 hours (GitHub often starts it later),
rebuilds the database from scratch, and publishes a static site:

1. **Ingest** the four 7-day CSVs. Strict parsing: rows with bad coordinates, timestamps in the
   future, negative FRP, implausible brightness or unknown day/night are rejected and counted.
   Requests that get no answer are retried after 1, 3 and 7 minutes (added 2026-10-30 after two
   NASA outages).
2. **Backfill** 60 days through the keyed API.
3. **Context:** join each location to the cached OpenStreetMap features and land use.
4. **Features:** per-location statistics, context and rule labels.
5. **Export** a snapshot (`snapshot.json` plus one detail file per location) for the static site.
   Built-in invariant tests run on the files before they are published.

The front end is React with a MapLibre map over Esri satellite imagery. Each location opens a
panel with its measurements, history, context and evidence sentences, plus Google Maps links.

### 3.3 The unit of analysis: a "location"

A location is a 0.01° grid cell, about 1 km across. Every detection falls into one cell, and all
history is kept per cell.

### 3.4 Statistics per location, over the whole ingested window

`observation_count`, `distinct_days` (days with at least one detection), median FRP, 90th
percentile FRP, median absolute deviation of FRP, median dual-band difference (short-wave minus
long-wave brightness temperature), night fraction, first and last seen, and the window length.
A **baseline is "usable"** only with at least 5 observations.

### 3.5 Context per location

Nearest mapped industrial feature within 10 km (name, category, distance), count of features
within 5 km, land cover (the nearest OpenStreetMap land-use parcel whose centroid is within
2 km: forest, shrubland, cropland, urban, industrial, water, barren, otherwise unknown), and
coverage: **surveyed** if the location's tile is in the OpenStreetMap cache, otherwise **not
surveyed**.

### 3.6 The rule engine (rule-v1): the authoritative classification

Rules run in this order, and the first match wins:

1. **Coverage gate.** Not surveyed → `unknown`, because a gap in our coverage is not evidence of
   no industry.
2. **Near industry:** nearest mapped feature ≤ **3 km**. Measured: confirmed persistent
   industrial locations sat 502 m to 2,976 m from the nearest mapped feature.
3. **Persistent:** `distinct_days` ≥ max(**4**, ceil(**0.25** × window days)). The threshold
   scales with history, because 4 days is strong evidence over a week but weak over two months.
   On the current ~61-day window it is 16 days.
4. **Upper excursion:** usable baseline, and p90 FRP ≥ **3 ×** median FRP, and p90 FRP
   ≥ **5 MW**. The floor stops 0.3 → 0.9 MW from counting as a 3× jump.

Decisions:

| Class (label on the site) | Condition |
|---|---|
| `industrial_fire` ("Possible industrial fire") | near industry, persistent, and an upper excursion |
| `persistent_industrial` ("Persistent industrial thermal source") | near industry and persistent |
| `natural_fire` ("Probable vegetation fire") | far from industry (> 5 km, or nothing mapped within 10 km), seen on ≤ 2 days, land cover forest, shrubland, cropland or unknown |
| `unknown` ("Not classified") | everything else |

Every rule records its criteria with the measured values, so each verdict can be explained.
Rule verdicts carry no probability, because a threshold comparison doesn't have one.

### 3.7 The machine-learning model: what it is and what it does

- **Algorithm:** scikit-learn RandomForestClassifier: 200 trees, max depth 12, min samples per
  leaf 5, class weights `balanced_subsample`.
- **What it learns:** to predict a location's rule label from **one detection alone**, with no
  history and no coordinates. The labels use the full multi-day history and the model sees one
  pass, so it can't simply re-derive the thresholds ("information asymmetry").
- **Why it exists:** a lone detection with no history can't be judged by the persistence rules,
  so the model gives a first estimate for it.
- **Training data:** detections from surveyed locations only. The current model has 40,948
  training and 13,163 test detections.
- **Features** (feature set `pass_context`, 37 features):
  - **Thermal:** FRP, log FRP, short-wave brightness, long-wave brightness, dual-band
    difference, scan, track, night flag, confidence, VIIRS-or-MODIS flag.
  - **Proximity:** distance to the nearest mapped feature (capped at 20 km), a no-feature-found
    flag, features within 5 km, land cover (one-hot).
  - **Pass context:** pixel area, FRP per km², log of that, brightness ratio, local solar hour
    (sine and cosine), and the nearest feature's category (one-hot). Also the other detections in
    the same pass (within 15 minutes and 5 km): their count, log count, log summed FRP and
    maximum FRP.
- **Split:** spatial hold-out by 1° blocks (145 training blocks, 62 test blocks), so one facility
  never lands in both training and test.
- **Metrics on the held-out blocks.** These measure agreement with the rules, not correctness:

  | Class | Precision | Recall | F1 | Test detections |
  |---|---|---|---|---|
  | industrial_fire | 0.000 | 0.000 | 0.000 | 300 |
  | persistent_industrial | 0.753 | 0.801 | 0.776 | 4,886 |
  | natural_fire | 0.926 | 0.971 | 0.948 | 3,840 |
  | unknown | 0.730 | 0.672 | 0.700 | 4,137 |

  Macro F1 is 0.606. Accuracy is deliberately not reported, because class imbalance would
  flatter it. Under 5-fold spatial cross-validation, `pass_context` raised macro F1 from 0.570
  (thermal + proximity) to 0.606 and won in every fold.
- **Top impurity importances:** distance to the nearest feature 0.262, features within 5 km
  0.208, land cover barren 0.070, land cover unknown 0.044, solar hour (cosine) 0.040, land cover
  industrial 0.032, category mining 0.028, night flag 0.025.
- **Ablation, 2026-09-23** (an earlier, smaller feature set):
  - with coordinates: macro F1 0.553
  - without coordinates: 0.572
  - thermal channels only: 0.416

  With proximity features removed, `natural_fire` precision roughly halves. So much of that
  class's score is leakage from the rule's own distance criterion.
- **At serve time:** the model is consulted only when the rules return `unknown` and the location
  is surveyed. It abstains below a top-class probability of 0.55. Any class whose held-out
  precision is below 0.5 is suppressed to `unknown`, which currently means every
  `industrial_fire` prediction. Possible industrial fires therefore come only from the rules.

### 3.8 Evidence and wording

The panel's evidence sentences are templates filled with computed values, each tagged
measured or computed and linked to its dataset. Every location carries a caution that a thermal
anomaly is not proof of a fire.

### 3.9 The "Ask" tab: a language model with a narrow job

Visitors can ask questions in plain language. Code computes every fact into a numbered
briefing, plus search tools over all locations. A language model writes the answer and must cite
those facts; a checker withholds any sentence whose numbers, names, comparisons or causes the
cited facts don't support. It runs on Ollama Cloud models through a Cloudflare Worker proxy;
Gemini is optional and not configured.

**The language model plays no part in classification.**

### 3.10 What the live site holds (snapshot built 2026-11-01 16:07 UTC)

- **Window:** 2026-09-02 to 2026-11-01.
- **Volume:** 133,363 detections at 49,769 locations; 30,787 locations (62%) are surveyed.
- **Recurrence:** 1,815 locations were seen on 4 or more days.

| Class | Locations | Detections |
|---|---|---|
| Possible industrial fire | 23 | 3,126 |
| Persistent industrial thermal source | 371 | 36,706 |
| Probable vegetation fire | 18,973 | 28,020 |
| Not classified | 30,402 | 65,511 |

## 4. Measured facts that shaped the design

- **FIRMS fires here are small** (24 h sample, 2026-09-18). FRP: median ~1.6 MW, p95 ~9.6 MW,
  p99 ~18 MW, maximum 57.8 MW. Thresholds that assume hundreds of MW would never fire.
- **The VIIRS dual-band difference is weak** (`bright_ti4` − `bright_ti5`, n = 2,000, 24 h).
  Median 23.3 K, p90 38.8 K, maximum 77.2 K; only 10 detections exceeded 60 K. It is used as one
  feature, never alone.
- **Refinery gas flares are weakly and intermittently visible.**
  - On 2026-09-18, no detections fell within 5 km of the Reliance Jamnagar or Vadinar refineries
    in 24 hours.
  - Over 60 days (snapshot of 2026-10-24), the Jamnagar refinery showed 3 recurring locations
    within 1.5 km (28, 28 and 18 days; peak 5.4 MW). Vadinar showed none.
  - VIIRS Nightfire, the product made for flares, needs a licence we don't have.
- **What persistent sources do appear:** coal-seam fires (Jharia), coal and industrial belts,
  power stations, steel plants. For example, Tata Steel Kalinganagar had 22 locations within
  5 km, seen on up to 48 of 60 days (2026-10-24).
- **NASA's Static Thermal Anomalies mask** (FIRMS, 2023: a 400 m grid of cells with 5 or more
  detections a year, filtered against inventories such as the WRI Global Power Plant Database).
  - It covered 14 of our 15 most-persistent plant locations and none of our 10 most-persistent
    mining locations; nothing over Jharia.
  - It can't be downloaded, so it can't be used as a full reference.
- **Heat at sea is real.** 40 locations off Mumbai (the Mumbai High oil-field area) recurred on
  up to 32 of 60 days, with a peak of 36 MW (2026-10-24).
- **Why locations go unclassified.** Of those locations (late October 2026), about:
  - 36% are near industry but not persistent;
  - 33% are not surveyed;
  - 25% are 3–5 km from industry (between the two thresholds);
  - 5% recur away from industry.
- **Land cover is mostly unknown** where we call vegetation fires: 9,010 of 10,140 `natural_fire`
  locations (89%) in the local database (2026-10-28).
- **Geostationary fire products don't help.** Himawari and FY-4A were found to miss most fires
  as small as ours, and ISRO's INSAT product targets large forest fires.
- **Sentinel-2 imagery is usable.** 27 of 30 sampled `natural_fire` locations had a scene under
  40% cloud within 15 days both before and after the first detection (2026-10-28). That counts
  cloud over the whole scene, so it is an upper bound.
- **The published verdicts follow the rules.** An audit on 2026-10-25 re-derived 96 published
  verdicts from their recorded criteria: 86 rule verdicts matched exactly, the other 10 were model
  estimates where the rules abstained, and none disagreed.

## 5. Decisions and their reasons

- **Rules first, model second.** History is the strongest discriminator. A routine source
  recurs with a stable baseline; an incident is a deviation from it.
- **No coordinates as features.** They let trees memorise "this exact place is industrial",
  which doesn't generalise.
- **Spatial block splits, never random point splits.** Random splits put the same facility in
  training and test.
- **Persistence relative to the window,** so a label means the same with 7 or 60 days of data.
- **Proximity thresholds from measured distances:** 3 km to attribute, nothing beyond 5 km. A
  375 m pixel can't support attribution further out.
- **Abstain below 0.55, suppress classes with precision below 0.5,** and never classify
  unsurveyed locations.
- **No image or CNN models.** There is no labelled imagery separating industrial from vegetation
  heat.
- **Hand-set or literature thresholds never become claims.** Any new signal is shown as evidence
  first, and enters classification only if the hand-check (section 6) shows it helps.
- **Rejected after review:**
  - showing a model probability as "confidence";
  - risk scores with decimals or hand-set weights;
  - risk levels from probability cut-offs or natural breaks;
  - PCA as a ranking of importance;
  - yearly weather averages in place of the weather on the day;
  - burn ratio (NBR) from a single image;
  - YOLO on true-colour images;
  - dropping offshore heat;
  - industrial buffers wider than 5 km.

## 6. Known weaknesses and open problems

- **No ground truth.** Every metric measures agreement with our own rules. A blind hand-check is
  ready but not yet labelled:
  - The sample is 271 locations from the 2026-10-24 snapshot: all 21 possible industrial fires,
    100 persistent industrial, 100 probable vegetation fires and 50 not classified.
  - People label each one industrial, vegetation, other or can't tell from imagery, without
    seeing our verdict.
  - Precision per class will come with Wilson 95% intervals.
- **The class that matters most is the thinnest.** There are 23 possible industrial fires, and
  the model can't learn them from one pass. The "excursion" rule may also flag routine variation
  at steel plants and coke ovens.
- **"Probable vegetation fire" rests mostly on absence.** It means no mapped industry nearby and
  two days or fewer. Unmapped facilities, brick kilns, landfills, urban fires and offshore flares
  can all pass. A known bug: 5 single detections 65–70 km off Mumbai are labelled vegetation
  fires.
- **OpenStreetMap coverage is uneven,** and 38% of live locations are unsurveyed.
- **Location uncertainty.** A VIIRS pixel is 375 m at nadir and grows toward the swath edge
  (`scan` × `track`). A source can light more than one pixel, and our 1 km cells can split one
  plant into several locations.
- **The data is only as current as FIRMS.** It arrives about 3 hours after the overpass, from a
  few overpasses a day. Clouds hide fires.

## 7. Ideas already queued (refine or overturn them; don't just repeat them)

1. **A vegetation check:** require a vegetated share from a 10 m land-cover map (ESA WorldCover
   2021 or the annual Esri / Impact Observatory map) before "probable vegetation fire".
2. **Weather before each detection** (ERA5 via Open-Meteo): rain, humidity, soil moisture,
   possibly the Fire Weather Index.
3. **A before/after burn scar.** dNBR between clear Sentinel-2 scenes before and after the first
   detection, plus NDVI before it to show vegetation was there.
   - Formulas: NBR = (B8A − B12)/(B8A + B12), dNBR = NBR before − NBR after, NDVI = (B8 − B4)/(B8
     + B4).
   - Known confounders: harvest also lowers NBR, and stubble has low NDVI before burning.
4. **Permutation importance over spatial folds,** replacing impurity importance.
5. **Slope,** only if 1–3 help.
6. **Named priority levels** from stated rules, with no decimals.

## 8. A new hypothesis from the team (2026-11-01)

The team lead saw, on the live map, a location labelled as a vegetation fire right next to an
industrial area. In their words, the idea is:

- Heat from industrial areas affects the temperatures around them.
- Heat detected in the surroundings of industry is therefore not, by itself, a sign of a fire
  accident or an emergency, though there is still some possibility of one.
- Fire accidents are more likely where the heat is actually produced, at extreme temperatures.
- The product should have a section that ranks the places where fire accidents are most likely.
  It would give priority to locations where the heat is the source itself and at its most
  extreme, and less to heat that only reflects its surroundings.

Please evaluate this seriously and physically:

- **Can industrial heat produce detections around the source?** Active-fire algorithms flag a
  pixel whose ~4 µm radiance looks like a fire against its background, not warm air. So by what
  mechanisms could an industrial source produce detections in neighbouring pixels or locations?
  Consider geolocation error, the sensor's point-spread function, pixel growth and overlap toward
  the swath edge, large or very hot sources, plumes, and unmapped facilities. How often does each
  happen at 375 m and 1 km?
- **How should such detections be attributed?** For example: spatial clustering of all
  detections from one pass around a point source, PSF-aware attribution, or merging adjacent
  cells.
- **What would "extreme heat at the source" mean in measurable terms?** FIRMS gives FRP,
  brightness temperatures and pixel size. Is FRP per unit area, a sub-pixel fire temperature or
  area estimate (Dozier-style, from the two VIIRS I-bands), the deviation from a location's own
  baseline, or something else the right quantity? Which of these can be estimated reliably from
  the FIRMS CSV fields alone?
- **How would we rank "likely fire accidents" honestly,** with no ground truth and without inventing a
  risk score?

## 9. Constraints for any proposal

- **Data:** free and open only, from sources we can reach without new paid services. We have a
  FIRMS MAP_KEY. A new free account is possible but the owner must create it. Large one-off
  downloads are fine if justified; per-detection calls to rate-limited services are not
  (Overpass taught us that).
- **Compute:** a free GitHub Actions runner (Ubuntu) with a 50-minute job, every few hours. Anything heavier must be precomputed offline and cached. The stack is Python
  3.13, NumPy, scikit-learn and SQLAlchemy, with no GDAL today. The site is static.
- **Explainability:** every output must be explainable as computed values, with a stated rule or
  formula. Abstaining must be possible when inputs are missing.
- **Validation:** with no ground truth, propose how to test each method against the 271-location
  blind hand-check and against any open reference data you know to exist and be accessible.

## 10. What we want from you

1. **Diagnosis.** Where is the current method most likely wrong, given the facts above? Rank the
   failure modes by how much they hurt accuracy for industrial fires and for likely fire
   accidents.
2. **Three to six new methods**, ranked by expected value against effort. For each:
   - the physical or statistical basis;
   - the exact formula or algorithm, with every variable mapped to a FIRMS field, one of our
     per-location statistics or a named open dataset;
   - how to set its parameters without ground truth, citing literature where you can;
   - whether it should be a rule criterion, a model feature, or evidence only;
   - expected failure modes and confounders;
   - data and compute cost under section 9;
   - a minimal experiment we can run in a day on our data to see whether it helps.
3. **A direct assessment of section 8:** what is physically right, what isn't, and the best
   measurable version of the "likely fire accidents" section.
4. **Methods to try on the existing data.** Consider temporal signatures (regularity of
   recurrence, day-night pattern, FRP stability, change-point detection on a location's FRP
   series), spatial signatures (fixed point source against a moving fire front), radiometric
   signatures, and multi-year history from FIRMS standard-processing archives. Say which ones
   our data supports and which it doesn't.
5. **References** with DOIs or URLs, only for sources you are confident exist.

Format: start with a one-page summary table, then a section per method. Give formulas in plain
notation and steps as pseudo-code. Mark every assumption as an assumption.

## 11. Files in our repository you can open

- Rules: https://github.com/jaystark16/HeatDetect/blob/main/backend/app/labels.py
- Per-location statistics and context: https://github.com/jaystark16/HeatDetect/blob/main/backend/app/features.py
- Model features, abstention, suppression: https://github.com/jaystark16/HeatDetect/blob/main/backend/app/model.py
- Training and spatial split: https://github.com/jaystark16/HeatDetect/blob/main/backend/app/train.py
- FIRMS client and parser: https://github.com/jaystark16/HeatDetect/blob/main/backend/app/ingest/firms.py
- Data and model notes: https://github.com/jaystark16/HeatDetect/blob/main/DATA.md
- Measured findings: https://github.com/jaystark16/HeatDetect/tree/main/docs/findings
- Design decisions: https://github.com/jaystark16/HeatDetect/tree/main/docs/adr
- Hand-check method: https://github.com/jaystark16/HeatDetect/blob/main/docs/validation/README.md
