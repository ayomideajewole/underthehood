# Under The Hood

Follow Nigeria's public money: what the federal government, 36 states, the FCT and 774 local
governments receive from the Federation Account, raise themselves, and owe — with every
figure traced to the official document it came from.

## How it works

```
 official sources                 pipeline/ (Python)                       web/ (Next.js, static)
 ─────────────────                ──────────────────                       ──────────────────────
 OAGF WP media API  ─┐            fetch.py   discover + download           /                overview, map, ranking
 DMO RSS feeds      ─┼──► data/raw ─► build.py  parse (cached) + reconcile  /state/<id>/      state page
 NBS microdata      ─┤            sources/   oagf · dmo · nbs · geo · news  /state/<id>/lga/<lga>/  774 council pages
 Outlet RSS + GNews ─┘                       └─► web/public/data/*.json ──► /debt/ /data/ (open data downloads)
```

| Source | What we take | Discovery |
|---|---|---|
| OAGF monthly FAAC disbursement PDFs | Allocation to FG / each state (with deductions at source) / each of 774 LGCs | `oagf.gov.ng/wp-json/wp/v2/media` |
| DMO sub-national & total public debt PDFs | Domestic debt (quarterly), external debt in USD (half-yearly), CBN conversion rate | DMO RSS |
| NBS IGR workbook | IGR per state 2019–2025 by tax type | microdata catalog 170 |
| NPC 2022 projections (HDX COD-PS) | State population | static |
| GRID3 boundaries (geoBoundaries, CC BY 4.0) | State + LGA polygons | static |
| Nigerian outlet RSS + Google News per state | Fiscal news tagged by state / LGA / topic | RSS |

### Reconciliation
Every OAGF report is checked: the parsed council rows must sum to the report's own per-state
LGC summary, to the kobo. Report layouts change month to month (2- vs 3-column council
listings, columns for augmentation / EMTL / solid minerals that come and go), so state tables are
mapped by header text and council rows by column position. Where the **source** is internally
inconsistent (e.g. May 2026 Kano councils), the site shows a data-integrity flag rather than
silently "fixing" it. DMO totals are checked against each document's printed total.

## Run it

```bash
python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements.txt
.venv/bin/python pipeline/fetch.py      # download anything new (+ news)
.venv/bin/python pipeline/build.py      # parse + write web/public/data
cd web && npm install && npm run dev    # http://localhost:3000
npm run build                           # static site in web/out/
```

First build parses ~40 PDFs (~1 min each); results are cached in `data/interim/`, so later
builds only parse new documents. `.github/workflows/refresh.yml` runs fetch + build daily.

## Layout
- `pipeline/sources/oagf.py` — FAAC PDF parser (Table I, Table III, LGC detail + summary)
- `pipeline/sources/dmo.py` — debt PDFs
- `pipeline/sources/nbs.py` — IGR workbook
- `pipeline/sources/geo.py` — boundaries → per-state LGA GeoJSON, name-matched to OAGF
- `pipeline/sources/news.py` — RSS ingestion + state/LGA/topic tagging
- `web/src/app` — pages; `web/src/components` — charts, map, explorer
