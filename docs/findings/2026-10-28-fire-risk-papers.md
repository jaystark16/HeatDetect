# Paper reviews: fire-risk models and a wildfire dashboard

**Question:** what can HeatDetect adopt from the papers the owner shared on 2026-10-28?

**Answer:** a few ideas, none of their numbers. None of the papers tells heat sources apart,
which is what SIH26162 asks for. Papers 1 and 2 map where fires are likely to start; paper 3
treats every hotspot as a wildfire. The ideas worth testing are a vegetation check (papers 1 and
2) and a before/after burn-scar check (paper 3's NBR, done properly). Checking paper 2 also turned
up NASA's Static Thermal Anomalies layer (last section).

## Paper 1: FY-4A forest-fire risk model

Zheng et al., "Forest Fire Forecasting and Early Warning Model Based on Satellite FY-4 and Other
Multi-Source Data", *Applied Sciences* 16, 2311 (2026), https://doi.org/10.3390/app16052311
(open access, CC BY 4.0).

### What it does

- Study area: Liangshan Prefecture, Sichuan, mountain forest, 2018–2021. The fires are records
  from the prefecture's forestry bureau, not satellite detections.
- Seven factors. Static: elevation, slope, aspect, land-cover type (30 m DEM and a land-cover
  map). Dynamic, from FY-4A AGRI resampled to 4 km: NDVI (a monthly composite, to get round
  clouds), NDII7 (canopy water: near-infrared against 2.2 µm) and TVDI (dryness: land-surface
  temperature against NDVI).
- A logistic regression in two parts: a static part computed once, and a dynamic part refreshed
  with each FY-4A scan (every 15 min). Negatives are randomly placed "non-fire" points. Cut-offs
  from the ROC curve (Youden's index) turn the probability into low, medium and high risk.
- Reported: validation AUC 0.77 and accuracy 71.5% (training AUC 0.904).
- It names FY-4A's 3.7 µm and 10.8 µm bands as the ones for fire detection, but detects nothing
  with them.

### How much weight it can bear

- The sample counts don't reconcile: 64 fire records but 97 fire points in the sample, and 116
  non-fire points is not the stated 1.5 times.
- The "logistic" coefficients in Table 13 for the constant, elevation, slope, aspect and land
  cover equal the linear-regression coefficients in Table 12; the other three differ from them by
  one digit each (0.030 / 0.430, 0.109 / 1.109, 0.928 / 0.328). A separate logistic fit would not
  reproduce them.
- The text argues that drier vegetation (lower NDII7) and steeper slopes raise the risk. The
  fitted signs say the opposite for both.
- In Table 12 only the dryness index TVDI is distinguishable from zero (t = 4.4; every other
  factor |t| < 0.3).
- The PCA "weights" never see the fire label and come out nearly flat (11–16%), so they rank
  nothing.
- 54% of the samples are non-fire, so always answering "no fire" scores 54% against the reported
  71.5%. The 8:2 split is not described as spatial.
- Section 3.5 and the conclusions define the low, medium and high cut-offs differently.

### What we can use

**1. A vegetation fire needs vegetation.** The paper found no fires where NDVI was below 0.2, and
treats NDVI at or below 0 (water, cloud, snow, bare rock) as ground that cannot burn. Our
`natural_fire` rule has no such check.

Measured on the local database built 2026-10-24 (19,889 locations):

| Land cover on the location | `natural_fire` | All labels |
|---|---|---|
| `unknown` | 9,010 | 15,906 |
| `forest` | 1,130 | 1,883 |
| `industrial` or `barren` | 0 | 2,100 |

So 89% of `natural_fire` locations rest only on "no mapped industry within 5 km" and "seen on 2
days or fewer". `cropland`, `shrubland`, `urban` and `water` never occur, because the Overpass
query fetches forest, wood, quarries and industry but not farmland, scrub, housing or reservoirs
(`build_query` in `app/ingest/osm.py`).

Candidate: the vegetated share of each location from a 10 m land-cover map, either ESA
WorldCover 2021 or the annual Esri / Impact Observatory map (paper 2). Both are CC BY 4.0
cloud-optimised GeoTIFFs, so only the windows around our locations need reading.
`natural_fire` would then need a minimum share, set from the measured distribution and checked
against the hand-check. That would also stop offshore heat, such as the detections off Mumbai,
counting as vegetation, and it gives the crop vs forest split (ROADMAP idea 5). Needs the owner's
download approval and an entry in `app/datasets.py`. A map is only as recent as its year, so a
plant built since may appear as cropland; that belongs in the dataset's limitations.

**2. Dryness before each detection.** The one factor distinguishable from zero in the paper's
Table 12 is a dryness index. Its satellite versions (TVDI, NDII7) need cloud-free optical scenes
and a fit per scene. ERA5 through Open-Meteo (the approved weather phase) gives rain, humidity and
soil moisture with no cloud gaps. The Fire Weather Index of the Canadian rating system, which the
paper calls the most widely applied, can be computed in deterministic code from ERA5's daily
temperature, humidity, wind and rain; its drought codes need some weeks of prior weather to
settle. Vegetation burns after dry spells; industrial heat does not depend on the weather. Same
gate as the weather phase: it feeds the classification only if the hand-check shows it helps.

**3. Slope, later.** Large plants stand on level ground, so a steep slope argues against an
unmapped factory, though not against a mine or quarry. Needs a DEM; no source checked yet. If
aspect is ever used, encode it as sine and cosine: the paper scales it linearly, which treats
directions either side of north as far apart.

Already in place: static context per location with per-detection features on top (the paper's
static and dynamic parts); the 3.7 µm against 11 µm difference (`dual_band_delta_k`); land cover
one-hot encoded (the paper feeds land-cover codes in as one number); importance measured by
ablation under spatial cross-validation rather than by PCA.

### What we won't use

- **A geostationary fire feed** (FY-4A, Himawari, INSAT). Their 2–4 km pixels miss small fires.
  Himawari AHI undercounts fires of 40 MW or less and missed about 66% of the hotspots MODIS saw in
  June 2015 (about 80% of those near 15 MW); a small validation study found the FY-4A fire product
  missing fires under 4 MW. Our median FRP is about 1.6 MW. The half-hourly revisit would show how
  long a large fire burns within a day, but our day/night features already carry the main diurnal
  signal. If large fires ever need it, ISRO's INSAT-3D/3DR fire points on MOSDAC (half-hourly,
  4 km, aimed at large forest fires) suit an Indian brief better than FY-4A.
- **Risk levels from probability cut-offs, and expert-weighted factors (AHP).** One is a model
  score shown as certainty, the other hand-set weights; `SOUL.md` and `ROADMAP.md` reject both.
  Forecasting ignition is also outside SIH26162.
- **Randomly placed "non-fire" points.** We classify detections, so every sample is already a
  detection.
- **Random point splits and accuracy as the headline.** We keep spatial blocks and per-class
  precision.

## Paper 2: machine-learning fire-risk map of Jinan

Wei, Han and Lang, "Fire risk assessment using machine learning techniques: a case study of Jinan
City, China", *Scientific Reports* 16, 6410 (2026), https://doi.org/10.1038/s41598-026-37074-0
(open access).

### What it does

- Fires: 7,563 MODIS detections from FIRMS (1 km, 2001–2024) inside Jinan, every one taken as a
  fire. Non-fire points at 1:1, placed at least 500 m from any fire point; 15,126 points, split
  75 / 25.
- Fifteen factors, all resampled to 30 m: six weather factors (2023 averages), elevation, slope,
  aspect, vegetation cover, NDVI, 10 m land cover (Esri / Impact Observatory, from Sentinel-2),
  population (LandScan), and distance to roads and rivers (OpenStreetMap).
- Five models (random forest, SVM, LightGBM, MaxEnt, a CNN): accuracy 72–83%, AUC 0.86–0.90. Then
  a five-level risk map by natural breaks, factor importances (land cover and NDVI first),
  seasonal maps and district priorities.

### How much weight it can bear

- No step separates industrial or other recurring heat from fires, though the paper itself notes
  industrial zones in its top-priority district. Its map cannot tell where fires start from where
  heat is produced routinely. It explains the summer peak by outdoor activity and electrical
  loads, which a satellite cannot see; the paper itself says satellites miss indoor fires.
- The 75 / 25 split is not described as spatial. With 24 years of detections, the same sites can
  land on both sides, so the scores partly measure recognising known sites.
- A MODIS pixel is about 1 km across, so a "non-fire" point 500 m from a detection can sit inside
  that detection's pixel.
- The weather is 2023 averages applied to fires from 2001 to 2024; the authors say so.
- The five models sit within a few points of each other on one split, with no uncertainty given,
  so the ranking isn't established. How the CNN's factor importances were computed isn't stated.

### What we can use

- **A newer land-cover source** for the vegetation check (paper 1, idea 1). The Esri / Impact
  Observatory map is annual: 2017–2023 on Planetary Computer and AWS (a version reaching 2024 is
  reported), CC BY 4.0. A recent year shrinks the "plant built since" problem of WorldCover 2021.
- **Permutation importance on held-out data.** The paper notes that permutation importance is more
  reliable than the impurity (Gini) measure. `app/train.py` records scikit-learn's
  `feature_importances_`, the impurity measure, which is computed on training data and favours
  continuous features such as distance. Our claim that reliance on proximity is measurable would
  rest better on permutation importance over the spatial folds.
- **A pitch point.** It shows what happens when FIRMS hotspots are taken as fires: separating the
  sources is the step it skips, and the step SIH26162 asks for.

### What we won't use

The five-level risk map, the CNN (no labelled image data for our task; image models are already
parked), randomly placed "non-fire" points, and yearly weather averages in place of the weather on
the day.

## Paper 3: a wildfire monitoring dashboard

Joshi, Kale and Gaur, "Wildfire Early Detection and Risk Forecasting Using Satellite Imagery and
Climate Data", 2026 IEEE IATMSI conference, https://doi.org/10.1109/IATMSI68868.2026.11465953.
Paywalled: cite it by DOI and keep the PDF out of the repo.

### What it does

- Takes the last 24 hours of FIRMS hotspots worldwide, keeps the highest-FRP ones at least 50 km
  apart, and fetches Sentinel-2 imagery of each from the past seven days through the Sentinel Hub
  API.
- A YOLOv8 model, fine-tuned on a Roboflow dataset of satellite wildfire images, draws boxes
  around fire and smoke in a true-colour image.
- Burned area: pixels with NBR (Sentinel-2 bands 8A and 12) below 0.1, times the 20 m pixel area.
- A "fire behaviour forecast": points for wind, humidity, slope and NDVI (weather from
  OpenWeatherMap, elevation from Open-Elevation), summed into Low, Moderate, High or Extreme.
- A Streamlit dashboard; the backend precomputes one JSON file that the front end loads.

### How much weight it can bear

- Every hotspot is treated as a wildfire. It notes that FIRMS includes other heat sources, then
  does nothing about them, and that is the whole of SIH26162.
- The YOLO scores (precision 0.91, mAP@0.5 0.92) come from the Roboflow dataset's own validation
  split, not from images of the fires the pipeline processes.
- The image can be up to seven days older than the hotspot, so it can't confirm that hotspot.
- NBR below 0.1 on a single image also marks bare soil, stubble, roads and plants as burned. The
  source it cites for NBR (Key and Benson) sets its thresholds on the change in NBR between a
  before and an after image.
- The forecast points are set by hand. The only validation is one case study, and the stated
  "±5% variance" has no derivation.

### What we can use

1. **A before/after burn-scar check: the paper's NBR, done properly.** Compare NBR over a
   location between a clear Sentinel-2 scene before the first detection and one after. A fresh
   scar is positive evidence for `natural_fire`, which today rests mostly on the absence of mapped
   industry; an industrial source leaves none.
   - Sentinel-2 L2A is free on AWS with no account (Earth Search STAC, collection
     `sentinel-2-l2a`).
   - Measured 2026-10-28: 27 of 30 sampled `natural_fire` locations have a scene under 40% cloud
     within 15 days both before and after the first detection. That cloud figure covers the whole
     scene, so cloud over the location itself still needs Sentinel-2's scene classification layer;
     27 of 30 is an upper bound.
   - Known confounders: a harvest also lowers NBR, and a fire under a forest canopy may leave
     little scar, so no scar is not evidence against a fire. Thresholds would come from Key and
     Benson's change classes and the hand-check, not from the paper.
2. **Imagery from the detection's date.** The paper's aim of tying an alert to imagery fits a fix
   already listed in `CONTEXT.md`: the Alerts tab's Worldview links carry no date, while
   `app/validation.py` already builds dated ones.
3. **The architecture, already ours:** a backend that precomputes and a front end that loads one
   file, like our snapshot.

### What we won't use

YOLO on true-colour images (no labelled data for industrial against vegetation heat, and image
models are already parked); single-date NBR; the hand-set forecast points (if fire danger is ever
wanted, the Fire Weather Index is the published version); and OpenWeatherMap and Sentinel Hub,
which both need accounts where Open-Meteo and AWS don't.

## Also reviewed, not used

Mugunthan, "Early Prediction of Fire Accident in Petroleum Industries by Statistical Machine
Learning Algorithm", *Journal of Innovative Image Processing* 3(3), 157–173 (2021),
https://doi.org/10.36548/jiip.2021.3.001. It scores plant safety from records such as
extinguishers, alarms and fire drills, with no satellite or thermal data. It names no dataset and
reports no metric values; parts of the text and many references are off topic (road safety,
medical imaging). Nothing to adopt, and not citable.

## Found while checking: NASA's Static Thermal Anomalies layer

Since 7 March 2025 (updated 11 September 2025), the FIRMS map's Experimental mode has had a
provisional **Static Thermal Anomalies** mask. It was built from 2023 detections summed on a
400 m grid; cells with 5 or more detections were buffered and smoothed, then filtered against
inventories of industrial and natural heat sources. A companion layer flags detections that fall
inside it, and FIRMS adds industrial-plant and power-plant reference layers. NASA takes no
responsibility for the accuracy of the source inventories.

- **Pitch.** The opening line "satellites tell you where unusual heat is, not what caused it" is
  now partly answered by FIRMS itself for recurring sources, and judges may ask how we differ. The
  mask marks where heat recurred in 2023. We classify each location from the last 60 days, show the
  rule and numbers behind every verdict, flag a known site that departs from its own baseline
  (`industrial_fire`), and abstain where context is missing. See `PITCH.md`.
- **Checked 2026-10-28.** The mask can't be downloaded. Across our 25 most persistent locations it
  covered 14 of the 15 plant locations and none of the 10 mining locations, Jharia included. See
  `2026-10-28-firms-static-thermal-anomalies.md`.
- **A source-type flag.** Secondary sources describe a `type` flag (0 presumed vegetation fire,
  1 volcano, 2 other static land source, 3 offshore). The FIRMS FAQ says near-real-time data and its
  download tool carry no such attribute, so it isn't in what we ingest.

## Sources

- Zheng et al. 2026: https://doi.org/10.3390/app16052311
- Wei, Han and Lang 2026: https://doi.org/10.1038/s41598-026-37074-0
- Joshi, Kale and Gaur 2026: https://doi.org/10.1109/IATMSI68868.2026.11465953
- Mugunthan 2021: https://doi.org/10.36548/jiip.2021.3.001
- Sentinel-2 L2A on AWS: https://registry.opendata.aws/sentinel-2-l2a-cogs/ (STAC:
  https://earth-search.aws.element84.com/v1)
- FIRMS Static Thermal Anomalies (NASA Earthdata, 2025):
  https://www.earthdata.nasa.gov/news/blog/firms-releases-new-features-identify-active-fires-type
- FIRMS `type` flag (secondary): https://gee-community-catalog.org/projects/firms_vector/ and
  https://bellingcat.gitbook.io/toolkit/more/all-tools/nasa-firms
- Xu et al. 2017, Himawari-8 AHI fire detection and FRP, *Remote Sensing of Environment* 193,
  138–149: https://doi.org/10.1016/j.rse.2017.02.024
- Celiz et al. 2021, accuracy of the FY-4A Fire/Hotspot product:
  https://isprs-archives.copernicus.org/articles/XLVI-4-W6-2021/91/2021/
- INSAT-3D/3DR active fire algorithm (ACRS 2017):
  https://a-a-r-s.org/proceeding/ACRS2017/Missing_Proceedings/1517.pdf
- ESA WorldCover on AWS: https://registry.opendata.aws/esa-worldcover-vito/
- Esri / Impact Observatory annual land cover: https://planetarycomputer.microsoft.com/dataset/group/io-land-cover
  and https://registry.opendata.aws/io-lulc/
