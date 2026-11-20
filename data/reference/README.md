Static reference inputs, committed so the pipeline runs anywhere without extra downloads.

| File | Source | Licence |
|---|---|---|
| `population_adm1_2022.csv` | NPC 2022 projections via OCHA HDX COD-PS (`nga_admpop_adm1_2022.csv`), https://data.humdata.org/dataset/cod-ps-nga | CC BY-IGO |
| `adm1.geojson`, `adm2.geojson` | GRID3 state/LGA boundaries via geoBoundaries gbOpen NGA (commit 9469f09), https://www.geoboundaries.org/ | CC BY 4.0 |
| `worldpop_v3_states_2025.csv` | WorldPop/GRID3 NGA population v3.0 (Aug 2025) state totals, scaled to UN WPP 2025, https://data.worldpop.org/repo/wopr/NGA/population/v3.0/ — shown as the alternative estimate in the population range | CC BY 4.0 |
| `state_budget_sources.csv` | Where each pilot state publishes its quarterly Budget Implementation Reports, and how `fetch.py` discovers them: `wp_media` (the site's WordPress media API), `page` (PDF links on a listing page) or `seed` (known report URLs only, for sites that block discovery). Add a row to add a state. | — |
