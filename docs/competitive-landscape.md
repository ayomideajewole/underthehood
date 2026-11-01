# Competitive landscape (researched Nov 2026)

| Who | What they do | Strength | Gap we can exploit |
|---|---|---|---|
| **BudgIT** — State of States, Open States portal, Tracka, GovSpend | Annual state fiscal ranking (from audited statements); repository of state budget docs; field officers tracking constituency/capital projects; federal TSA payment explorer (from Open Treasury) | Brand, 15 years of credibility, field network in ~32 states, deep reports | Reports are annual PDFs, ~1 year lagged. Tracka is project-centric and federal-constituency heavy. No monthly, per-LGA view of allocations combined with debt and IGR. |
| **Agora Policy** — LGA Accountability Portal (launched Jun 2026) | FAAC allocations to all 774 councils since 1999, LGA profiles, elected officials | Long LGA history; LG-focused | Allocation-only: no state-government layer, debt, IGR, deductions or spending/news. Think-tank product, not built for mass sharing. |
| **CODE / Follow The Money** | Citizen-led tracking of specific funds and projects in communities; advocacy | Grassroots mobilisation, real-world outcomes | Campaign-by-campaign; no systematic data layer to point people at "their" numbers. |
| **Dataphyte** | Data journalism; data cards; a 2024 LGA FAAC dashboard | Good explainers | Dashboards are one-off and go stale; not a maintained, linked dataset. |
| **Eyemark / Citizens' Delivery Tracker** (FG) | Federal capital-project and MDA performance tracking | Official | Federal only; reported as incomplete for rural projects. Zero subnational coverage. |
| **Planned FG LG transparency portal** (Finance Ministry) | Proposed central portal for LG allocations, budgets, audited accounts | Would carry official weight | Announced, not live. If it launches, we should consume it, not compete with it. |
| **SERAP** | Litigation/FOI demanding governors account for FAAC | Legal pressure | Needs ready evidence — a natural partner and user. |

## Where Under The Hood is different
1. **One place, three tiers, every month.** FG vs states vs LGs, per state and per council, refreshed when OAGF publishes — not annual.
2. **Deductions at source.** Shows gross vs what actually arrived, and how much went straight to external-debt service. Nobody else surfaces this per state per month.
3. **Revenue + debt + allocation together.** FAAC dependence and debt-to-revenue in one view per state.
4. **Machine-verified, source-linked.** Every figure links to the agency PDF; every report is reconciled to its own totals, and contradictions inside official documents are published as an integrity log.
5. **Built to be shared.** Static pages per state and per LGA (fast on mobile data, SEO-indexable), one-tap WhatsApp share with a ready-made question for your council.
6. **Automated ingestion** from the agencies' own feeds (OAGF WordPress API, DMO RSS, NBS catalog) — cheap to run, hard to let go stale.

## What to do better than everyone (roadmap)
1. **Spending, not just receipts.** Crawl each state's budget office for quarterly Budget Implementation Reports (an SFTAS legacy — e.g. Niger State publishes Q2 2026), parse capex by MDA, and score publication timeliness per state.
2. **News → structured project records.** Use an LLM to extract {project, LGA, contractor, amount, status} from the news feed, so each LGA page gets a "what was announced/commissioned" list with sources.
3. **Citizen verification.** Let residents attach photos/geotags to a project ("is this road actually built?"). Partner with Tracka/CODE field networks instead of rebuilding them.
4. **Direct-payment tracker.** Per state: are councils paid directly post-Supreme Court ruling? Crowdsource + FOI; this is the hottest accountability issue in 2026.
5. **WhatsApp bot / USSD.** "Send your LGA name, get this month's allocation" — reaches people who never open a website. Monthly push when FAAC shares.
6. **Local languages.** Hausa, Yoruba, Igbo, Pidgin summaries per state page.
7. **Partnerships for distribution & credibility:** BudgIT (documents), Agora (LG history pre-2024), SERAP (legal use), community radio, campus/NYSC networks.
8. **Sustainability:** free public product; paid API/alerts for banks, rating agencies, DFIs and newsrooms that track subnational credit.
