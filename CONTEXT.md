# HeatDetect — current context

Verified against the repository and the running system on **2026-10-08**, not recalled
from memory. The pipeline appends continuously, so counts grow. Permanent rules are in
`AGENTS.md` and `SOUL.md`; history is in `MEMORY.md`.

**Repository:** https://github.com/jaystark16/HeatDetect
**Live dashboard:** https://jaystark16.github.io/HeatDetect/ (static, rebuilt every 3 hours)

## Competition

- **Smart India Hackathon 2026, problem SIH26162**: "AI-Based Detection and
  Classification of Industrial Fires and Persistent Thermal Sources". Organisation NTRO,
  category Software, theme Disaster Management. The title, category, deliverables and
  roles come from the team plan PDF, which isn't in the repo.
- Preparing for **round 2**. Dates not announced.
- Expected deliverables (from the problem statement, via the team plan): (1) segregate
  industrial fires from forest and other natural fires; (2) a GIS solution that stores
  results and shows them as map overlays.
- Team roles in the plan: AI/ML, GIS/Data, Backend, Frontend, Integration/Testing,
  Presentation/Research.

## Constraints

- **Hosting:** Vercel and Supabase are out. The owner has no project space left on
  either (as of 2026-09-18), so the plan PDF's "Vercel + Python cloud service" line is
  void. Free tiers only: GitHub Pages (live), Render (blueprint ready), Cloudflare
  Workers (proxy). See `DEPLOY.md`.
- **Accounts and secrets are the owner's to create.** No AI tool signs up for services
  or handles keys. List the needed secret by name and ask.
- **No credentials needed to run.** The FIRMS regional archives are open, and the OSM
  tile cache is committed. `FIRMS_MAP_KEY` is only for the 60-day backfill.
- **No ground truth exists.** VIIRS Nightfire needs a licence application, so all metrics
  measure agreement with a documented heuristic.

## Current state at a glance

| | |
|---|---|
| Detections ingested | **61,397** |
| Locations (~1 km cells) | **19,889** |
| Detection window | 2026-07-25 → 2026-10-06 (~73 days) |
| OSM facilities / land parcels | 39,493 / 74,955 (54 cached tiles, 1.7 MB) |
| Locations with surveyed industrial context | **16,715 of 19,889** (84%) |
| Backend tests / frontend tests / eval scenarios | **363** / **142** / **18** |
| Live site | HTTP 200, auto-rebuilt every 3 h |

**Label distribution (locations):** `natural_fire` 10,140 · `unknown` 9,528 ·
`persistent_industrial` 206 · `industrial_fire` 15.

**Shipped model:** `rf-20261008-pass_context-rule-v1-0a2fe936` (feature set
`pass_context`, retrained 2026-10-08). Its per-class metrics
are in the README's generated block; don't copy them here. Current headline:
`industrial_fire` has zero precision from the model, so it is suppressed and findings for
that class come only from the rules.

## What is deployed, and what is not

Check this before claiming anything works.

| Component | Status |
|---|---|
| Dashboard (GitHub Pages) | ✅ Live, rebuilt from FIRMS every 3 hours |
| Data refresh in CI | ✅ `FIRMS_MAP_KEY` secret is set, so each run backfills 60 days |
| Backend API (Render) | ❌ Not deployed. No `API_BASE_URL` variable, so the site serves the committed snapshot |
| Assistant proxy (Cloudflare) | ✅ Deployed 2026-10-23 at `https://heatdetect-assistant.jay16marvel-708.workers.dev`. `/health` returned `ollama: true, gemini: false`; The public site uses it since 2026-10-23 (`ASSISTANT_URL` set). Model order gemma4:31b, nemotron-3-super, beam, gpt-oss:120b, chosen by measurement (`docs/findings/2026-10-23-ollama-model-comparison.md`) |
| Gemini on the public site | Needs the `GEMINI_API_KEY` secret, which the owner sets. Without it the Ask tab answers from keywords only. With it, Gemini researches any question over all locations (tools, conversation memory) — verified locally 2026-10-09 |

Configured: secrets `FIRMS_MAP_KEY`, `OLLAMA_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; variable `ASSISTANT_URL` (all 2026-10-23).

## In progress / next

See `ROADMAP.md` for the full list. Most pressing:

0. **Publishing (since 2026-12-25):** finished work goes in a ready pull request, a scheduled
   cloud reviewer merges the ones whose CI passed and whose diff keeps `AGENTS.md`, and the
   site deploys only after CI passes on `main` (`AGENTS.md`, Publishing). The reviewer can
   start once the owner connects GitHub to their Claude account (claude.ai/connect-github).
   **In review (2026-12-25):** people within 5 km (WorldPop 2020) and the Alerts tab ranked by
   it, plus Antigravity's location checklist, CSV/GeoJSON export, alert levels, checks and
   brief, with their wording fixed: levels now go by how recently the heat was seen, Worldview
   links are dated, the checklist no longer says "episodic" or "routine" where the rule didn't,
   and a missing population figure says whether it is outside the data or wasn't computed.
   Tests: 363 backend, 142 frontend. Open decision: WorldPop's 2026 estimates (R2025A, alpha,
   about 46 MB, adds China and Afghanistan).
   Not ours and still uncommitted: the 2026-10-08 session's changes to `DATA.md`,
   `app/model.py`, `app/train.py`, `tests/test_evidence_and_model.py` and its findings doc.
   **Still to do (the owner wants a reminder before resuming):**
   - Blind hand-check (pushed): the team labels `docs/validation/2026-10-24-sample.csv`
     (271 locations) from imagery, then `python -m app.validation score` gives real
     precision per class.
   - The evidence sentence "Detected on N distinct days … in a 69-day window" means the span
     from the location's first to its last detection, while the persistence rule counts days
     against the whole data window (74 days locally), shown beside it in the checklist. Reword
     it in `app/evidence.py` and its tests.
   - Weather before each detection (Open-Meteo ERA5, approved): not started; it feeds the
     classification only if the hand-check shows it helps.
   - Found, not fixed: five single detections 65–70 km off Mumbai are labelled vegetation
     fires; some land gets no country (Meghna delta islands, around Jaffna, a gap at
     30.87 N, 74.34 E on the Punjab–Pakistan border); over 60 days the Jamnagar refinery
     recurs (3 locations within 1.5 km, up to 28 days), so the flare finding needs revisiting;
     9,010 of the 10,140 `natural_fire` locations (89%) have land cover `unknown`, so the label
     rests only on distance from mapped industry and days seen (measured 2026-10-28).
   - Ideas worth adopting from other SIH26162 entries and from papers reviewed on
     2026-10-28, and the ones rejected: `ROADMAP.md`.
   - Owner's idea (2026-11-01): a section ranking where fire accidents are likely, putting
     heat at its source ahead of heat near industry (`ROADMAP.md`). The owner is researching
     new methods in Claude with `docs/research/2026-11-01-research-prompt.md`.
   - Suomi NPP was due to stop on 2026-11-02. Ingestion carries on with NOAA-20/21 (a failed
     product does not fail the run); check that it has stopped, then remove it from
     `firms.PRODUCTS`.
1. Tighten the Ask tab's analysis sentences. Live test 2026-10-23: every number matched a
   recount, but two deep-mode sentences passed the gate while overreaching: the rules'
   classification "aligns with the classifier's precision" (those metrics measure agreement
   with the rules), and "seasonal fire activity" (a cause no fact states). The brief and
   deep answers also used slightly different Gujarat boxes (70 vs 91 vegetation fires);
   follow-ups now reuse the earlier search's exact filters, but the deep pass may not.
   States and countries are now searched by real boundary (2026-10-23); cities still
   use the model's approximate box.
2. Decide whether to host the backend on Render (`render.yaml` is ready) or keep the
   static snapshot for the demo.
3. Fill the plan PDF's Phase 8 gaps: alert panel and CSV/GeoJSON/report export.
4. Fix docs that went stale (2026-10-08): `.gitignore` and `render.yaml` describe the
   model as 2.4 MiB; it is 7.45 MiB. (The README "no LLM" line was fixed 2026-10-24.)

## Open questions

- When are the round 2 dates, and what are the judging criteria? Neither is recorded yet.
- Who on the team owns each role from the plan?
- Is the 7.45 MiB model artifact worth trimming (`n_estimators`, compression)?
- Does the 512 MiB Render free tier hold the API with this model loaded? Not measured.
