# NASA's Static Thermal Anomalies mask against our persistent locations

**Question:** does the FIRMS Static Thermal Anomalies mask already find what our
`persistent_industrial` class finds, and can we download it for a full comparison?

**Answer:** it finds the plants but not the mines, and it can't be downloaded. Across our 25 most
persistent locations, the mask covered 14 of the 15 plant locations and none of the 10 mining
locations. It shows nothing over the Jharia coalfield, which our data shows on up to 49 days of a
73-day window. FIRMS states that the layer is not available for distribution.

## The layer

- In the FIRMS map, Experimental mode, under "Static Thermal Anomalies" (layer `sta_mask`, served
  as map tiles named `sta_mask_2023`). A companion layer, `sta_detections`, tags detections that
  fall in or next to the mask.
- Built from 2023 detections on a 400 m grid: cells with 5 or more detections in the year,
  buffered and smoothed, then filtered against inventories of industrial and natural heat sources.
  The FIRMS blog names MODIS and Suomi NPP VIIRS as inputs; the FAQ names Suomi NPP VIIRS only. The
  one inventory named is the WRI Global Power Plant Database.
- Provisional. NASA takes no responsibility for the accuracy or completeness of the source
  inventories.
- **Not downloadable.** The FIRMS FAQ says the layer "is not available for distribution". So a
  full comparison against all our locations isn't possible, and we don't rebuild the mask from its
  map tiles.

## Spot check, 2026-10-28

- **Locations:** the 25 `persistent_industrial` locations seen on the most days, from the local
  database built 2026-10-24 (window 2026-07-25 to 2026-10-06).
- **Method:** in the browser, read the public map tiles at zoom 12 and counted mask pixels within
  ±0.006° (about 650 m) of each location's centre. Nothing was stored.
- **Control:** NASA's own example, the Chiquita Canyon landfill in California, shows mask pixels,
  so an empty result means there is no mask there, not that the read failed.

| Nearest mapped feature | Locations | In the mask |
|---|---|---|
| Plants: steel, power, oil and gas, cement, unnamed industrial | 15 | 14 |
| Mining: Jharia coal clusters (8), Belbaid, Belpahar coal mine | 10 | 0 |

- **In the mask:** AM/NS Hazira (2 locations), JSW Vijayanagar with the Toranagallu power station
  (3), JSW Dolvi, an unnamed industrial site in West Bengal (3), and in Pakistan the Kunnar LPG
  plant, Banda Dawood Shah, Guddu power station (2) and Zaman Cement.
- **Not in it:** every mining location, and one unnamed industrial site in Pakistan
  (32.885 N, 71.615 E).

## What it means

- **Pitch.** The mask marks inventoried plants where heat recurred in 2023. It leaves out mining
  heat, including the Jharia coalfield, which we classify as persistent. Detections there would not
  be tagged by its companion layer either. This is a measured difference we can show live. Scope it
  honestly: 25 locations, a provisional layer, checked on 2026-10-28.
- **Validation.** Agreement on 14 of 15 plant locations is partly independent support for those
  labels, since the mask uses a different year and different inventories. It says nothing about
  mining locations and can't be downloaded, so it doesn't replace the blind hand-check.

To show it: open the [FIRMS map with only the mask, over
Jharia](https://firms.modaps.eosdis.nasa.gov/map/#m:experimental;d:2026-10-21;l:sta_mask,countries,earth;@86.38,23.78,12.5z)
(nothing appears), then go to Hazira (21.10 N, 72.64 E), where the mask appears in pink. The map
reads its layers when the page loads, so reload after changing the link.

## Sources

- FIRMS blog, 2025-03-07:
  https://www.earthdata.nasa.gov/news/blog/firms-releases-new-features-identify-active-fires-type
- FIRMS wiki post, 2025-02-28:
  https://wiki.earthdata.nasa.gov/spaces/FIRMS/blog/2025/02/28/425855667/FIRMS+incorporates+static+thermal+anomalies+data+to+help+users+differentiate+between+vegetation+and+non+vegetation+fires.
- FIRMS FAQ: https://www.earthdata.nasa.gov/data/tools/firms/faq
