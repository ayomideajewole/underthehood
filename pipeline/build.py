"""Build the public datasets in web/public/data/ from the raw source documents.

    python pipeline/build.py            # parse (cached) + write datasets

Every figure in the output carries the document it came from, so the site can link
straight back to the official PDF/XLSX.
"""
import csv
import glob
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "pipeline" / "sources"))

from common import STATES, slug  # noqa: E402
import bir  # noqa: E402
import bir_ocr  # noqa: E402
import dmo  # noqa: E402
import geo  # noqa: E402
import nbs  # noqa: E402
import oagf  # noqa: E402

RAW = ROOT / "data" / "raw"
# Small, static, openly licensed inputs (population, boundaries) are committed here;
# everything in RAW is re-downloadable by fetch.py and kept out of git.
REF = ROOT / "data" / "reference"
CACHE = ROOT / "data" / "interim"
OUT = ROOT / "web" / "public" / "data"
OAGF_BASE = "https://oagf.gov.ng/wp-content/uploads/"


def cached(kind, path, fn):
    """Parse a source document once; re-parse only if its content changed. Keyed on a
    content hash (not mtime) so the cache stays valid when CI restores files elsewhere."""
    p = Path(path)
    key = CACHE / kind / (p.name + ".json")
    stamp = hashlib.sha256(p.read_bytes()).hexdigest()
    if key.exists():
        d = json.loads(key.read_text())
        if d.get("_stamp") == stamp:
            return d["data"]
    data = fn(str(p))
    key.parent.mkdir(parents=True, exist_ok=True)
    key.write_text(json.dumps({"_stamp": stamp, "data": data}))
    return data


def oagf_urls():
    media = RAW / "oagf" / "media.json"
    if not media.exists():
        return {}
    return {Path(m["source_url"]).name: m["source_url"] for m in json.loads(media.read_text())}


def load_faac():
    urls = oagf_urls()
    by_month = {}
    for f in sorted(glob.glob(str(RAW / "oagf" / "Disbursement-*.pdf"))):
        r = cached("oagf", f, oagf.parse_pdf)
        if not r["shared_month"]:
            continue
        r["url"] = urls.get(Path(f).name)
        r["table1"] = cached("oagf_t1", f, oagf.parse_table1)
        # Re-uploads (…-1.pdf, …-2.pdf) supersede the original for the same month.
        prev = by_month.get(r["shared_month"])
        if prev is None or Path(f).stem > Path(prev["file"]).stem:
            by_month[r["shared_month"]] = r
    return [by_month[m] for m in sorted(by_month)]


_EXTRA = re.compile(r"infrastructure development fund|intervention for state security|refund to 36 states", re.I)


def _key(name):
    return re.sub(r"[^a-z]", "", name.lower())


def match_councils(canon, names):
    """For each council name in a month's report, the index of the canonical council it is.
    Exact (normalised) name first, then fuzzy, then same position (lists are alphabetical)."""
    import difflib
    keys = [_key(c) for c in canon]
    free = set(range(len(canon)))
    out = [None] * len(names)
    for i, n in enumerate(names):
        k = _key(n)
        if k in keys and keys.index(k) in free:
            out[i] = keys.index(k)
            free.discard(out[i])
    for i, n in enumerate(names):
        if out[i] is None:
            cand = difflib.get_close_matches(_key(n), [keys[j] for j in free], n=1, cutoff=0.75)
            if cand:
                out[i] = next(j for j in free if keys[j] == cand[0])
                free.discard(out[i])
    for i in range(len(names)):
        if out[i] is None and i in free and len(names) == len(canon):
            out[i] = i
            free.discard(i)
    return out


def national_faac(months):
    rows = []
    for r in months:
        s = r["summary"]
        get = lambda pat: next((v for k, v in s.items() if re.search(pat, k, re.I)), None)  # noqa: E731
        rows.append({
            "month": r["shared_month"], "revenue_month": r["revenue_month"],
            "fgn": get(r"^FGN \(see"), "states": get(r"^State \(see"), "lgcs": get(r"^LGCs \(see"),
            "derivation": sum(v for k, v in s.items() if k.lower().startswith("13% derivation")),
            "extra_to_states": [{"label": k, "amount": v} for k, v in s.items() if _EXTRA.search(k)],
            "source": r["url"], "file": r["file"],
        })
    return rows


_COLLECTION = re.compile(r"cost of collection|refund to (ncs|nuprc)|refund on cost", re.I)
_GOVTS = re.compile(r"^(FGN|State|LGCs) \(see|^13% derivation", re.I)
_SET_ASIDE_NAMES = [
    (r"non.?oil excess", "Transfer to Non-Oil Excess Revenue Account"),
    (r"security emerg", "National Security Emergency Fund"),
    (r"\bNSIA\b", "Transfer to NSIA"),
    (r"MDGIF", "Transfer to MDGIF"),
]


def _set_aside_name(label):
    """The same fund is labelled differently month to month; use one name so totals add up."""
    for pat, name in _SET_ASIDE_NAMES:
        if re.search(pat, label, re.I):
            return name
    return re.sub(r"\s+for the month.*$", "", label, flags=re.I)


NEW_VAT_LAW = "2026-01"  # Nigeria Tax Act 2025: revenue from Jan 2026 is shared FG 10 / states 55 / LGs 35


def revenue_mix(months):
    """Where each month's gross Federation Account revenue came from and where it went, from Table I."""
    out = []
    for r in months:
        t = r.get("table1") or {}
        kinds = {c["label"]: c["kind"] for c in t.get("columns", [])}
        rows = t.get("rows", [])
        total_row = next((x for x in rows if x["label"].upper() == "TOTAL"), None)
        if not total_row:
            continue
        items = [x for x in rows if x is not total_row]
        # Fill any TOTAL cell the PDF extraction lost by summing that column (Oct 2024 has this).
        for c in kinds:
            if total_row["values"].get(c) is None:
                total_row["values"][c] = sum(x["values"].get(c) or 0 for x in items)
        by_kind = lambda row, k: sum(v for c, v in row["values"].items() if kinds.get(c) == k)  # noqa: E731
        main_deriv = next((x for x in items if x["label"].lower().startswith("13% derivation fund")), None)
        mineral_est = by_kind(main_deriv, "statutory") / 0.13 if main_deriv else None
        groups = {"governments": 0.0, "collection": 0.0, "extra_to_states": 0.0, "set_aside": 0.0}
        set_aside = []
        for x in items:
            amt = x["values"].get(next((c for c, k in kinds.items() if k == "total"), ""), 0.0) or 0.0
            if _GOVTS.search(x["label"]):
                groups["governments"] += amt
            elif _COLLECTION.search(x["label"]):
                groups["collection"] += amt
            elif _EXTRA.search(x["label"]):
                groups["extra_to_states"] += amt
            else:
                groups["set_aside"] += amt
                set_aside.append({"label": _set_aside_name(x["label"]), "amount": amt})
        statutory = by_kind(total_row, "statutory")
        out.append({
            "month": r["shared_month"], "revenue_month": r["revenue_month"],
            "gross": by_kind(total_row, "total"), "statutory": statutory, "vat": by_kind(total_row, "vat"),
            "other_streams": by_kind(total_row, "other"),
            "other_stream_labels": [c for c, k in kinds.items() if k == "other"],
            # Estimate: the 13% derivation fund is by law 13% of mineral (oil, gas, solid minerals) revenue.
            "mineral_est": min(mineral_est, statutory) if mineral_est else None,
            **groups, "set_aside_items": set_aside, "source": r["url"],
        })
    return out


BIR_NOTES = {}  # state -> what we found when its reports can't be read (from the sources list)
OCR_PENDING = []  # picture tables waiting for a Mac to read them (see bir_ocr)


def ocr_bir(sid, f, r):
    """A report whose summary table is a picture, read by OCR. Cached like a parse, but only made
    where macOS Vision exists; elsewhere the report waits (OCR_PENDING) rather than caching a miss."""
    key = CACHE / "bir_ocr" / sid / (f.name + ".json")
    stamp = hashlib.sha256(f.read_bytes()).hexdigest()
    if key.exists() and json.loads(key.read_text()).get("_stamp") == stamp:
        data = json.loads(key.read_text())["data"]
    elif bir_ocr.available():
        import pdfplumber
        with pdfplumber.open(f) as pdf:
            rows, has_revised, notes, period = bir_ocr.read_table(pdf.pages[r["page"] - 1])
        year, quarter = period or (r["year"], r["quarter"])
        data = {"year": year, "quarter": quarter, "has_revised": has_revised, "page": r["page"], "rows": rows,
                "notes": ["read by OCR; each row checked against its printed balance"] + notes}
        key.parent.mkdir(parents=True, exist_ok=True)
        key.write_text(json.dumps({"_stamp": stamp, "data": data}))
    else:
        OCR_PENDING.append(f"{sid}/{f.name}")
        return r
    return data if "personnel" in data["rows"] else r


def load_bir():
    """Parsed Budget Implementation Reports per state: one entry per (year, quarter)."""
    import csv
    with open(REF / "state_budget_sources.csv") as fh:
        sources = list(csv.DictReader(fh))
    pilot = [r["state"] for r in sources]
    BIR_NOTES.update({r["state"]: r["note"] for r in sources if r.get("note")})
    out = {}
    for sid in pilot:
        folder = RAW / "bir" / sid
        manifest = json.loads((folder / "manifest.json").read_text()) if (folder / "manifest.json").exists() else {}
        by_period = {}
        for f in sorted(folder.glob("*.pdf")):
            r = cached(f"bir/{sid}", f, bir.parse_pdf)  # per state: OpenStates copies share file names
            if r and r.get("unreadable") == "image":
                r = ocr_bir(sid, f, r)
            if not r or not r.get("year") or not r.get("quarter"):
                continue
            if r.get("unreadable") and (r["year"], r["quarter"]) in by_period:
                continue  # a readable copy of the same quarter wins
            key = (r["year"], r["quarter"])
            # A re-upload (…-1.pdf) of the same quarter supersedes the earlier file.
            prev = by_period.get(key)
            mirror = f.stem.startswith("openstates_")
            if prev and not r.get("unreadable") and not prev.get("unreadable"):
                if mirror and not prev["file"].startswith("openstates_"):
                    continue  # the state's own copy of a quarter beats the OpenStates copy
                if prev["file"].startswith("openstates_") and not mirror:
                    prev = None
            if prev is None or prev.get("unreadable") or f.stem > prev["file"]:
                by_period[key] = {**r, "file": f.stem, "source": manifest.get(f.name)}
        for v in by_period.values():
            v["notes"] = list(v.get("notes", [])) + _bir_checks(v)
        out[sid] = [{"period": f"{y}-Q{q}", **v} for (y, q), v in sorted(by_period.items())]
    return pilot, out


def _bir_checks(r):
    """personnel + other recurrent = recurrent; recurrent + capital = total. Returns caution notes."""
    if r.get("unreadable"):
        return []
    R, notes = r["rows"], []
    for col, label in (("ytd", "actuals"), ("approved", "budget")):
        try:
            a = R["personnel"][col] + R["other_recurrent"][col]
            b = R["recurrent_expenditure"][col]
            c = R["recurrent_expenditure"][col] + R["capital"][col]
            d = R["total_expenditure"][col]
        except (KeyError, TypeError):
            continue
        if abs(a - b) > max(1e6, b * 0.002) or abs(c - d) > max(1e6, d * 0.002):
            notes.append(f"{label} columns in this report don't add up; treat with caution")
    return notes


def bir_metrics(reports):
    """Headline spending figures from a state's latest report (year to date)."""
    reports = [r for r in reports if not r.get("unreadable")]
    if not reports:
        return None
    r = reports[-1]
    rows = r["rows"]
    g = lambda k, c="ytd": (rows.get(k) or {}).get(c)  # noqa: E731
    div = lambda a, b: a / b if a is not None and b else None  # noqa: E731
    return {
        "period": r["period"], "months": r["quarter"] * 3, "source": r["source"], "notes": r.get("notes", []),
        "personnel_ytd": g("personnel"), "personnel_budget": g("personnel", "approved"),
        "personnel_budget_used": div(g("personnel"), g("personnel", "approved")),
        "personnel_share_of_spend": div(g("personnel"), g("total_expenditure")),
        "personnel_vs_faac": div(g("personnel"), g("faac")),
        "overhead_ytd": g("overhead"), "capital_ytd": g("capital"), "capital_budget": g("capital", "approved"),
        "capital_budget_used": div(g("capital"), g("capital", "approved")),
        "total_spend_ytd": g("total_expenditure"), "total_budget": g("total_expenditure", "approved"),
        "budget_used": div(g("total_expenditure"), g("total_expenditure", "approved")),
        "faac_ytd": g("faac"), "igr_ytd": g("igr"),
    }


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "lgas").mkdir(exist_ok=True)
    months = load_faac()
    qa = []

    # ---- Debt ---------------------------------------------------------------
    dom, ext, tot = {}, {}, {}
    for f in sorted(glob.glob(str(RAW / "dmo" / "*.pdf"))):
        name = Path(f).name
        if "total-public-debt" in name:
            r = cached("dmo", f, dmo.parse_total)
            tot[r["as_at"]] = {**r, "file": name}
        elif "external" in name:
            r = cached("dmo", f, dmo.parse_external)
            ext[r["as_at"]] = {**r, "file": name}
        elif "domestic" in name:
            r = cached("dmo", f, dmo.parse_domestic)
            dom[r["as_at"]] = {**r, "file": name}
    dmo_url = lambda fn: "https://www.dmo.gov.ng/" + fn[:-4] + "/file"  # noqa: E731

    # ---- IGR ----------------------------------------------------------------
    igr_files = sorted(glob.glob(str(RAW / "nbs" / "igr*" / "IGR_DATA_*.xlsx")))
    igr_file = igr_files[-1]
    igr = cached("nbs", igr_file, nbs.parse_xlsx)
    igr = {int(y): v for y, v in igr.items()}
    igr_years = sorted(igr)

    # ---- Population (NPC projection via HDX COD-PS) ----------------------------
    pop = {}
    from common import state_id
    with open(REF / "population_adm1_2022.csv") as fh:
        for row in csv.DictReader(fh):
            sid = state_id(row["ADM1_EN"].replace("Federal Capital Territory", "FCT"))
            if sid:
                pop[sid] = int(row["T_TL"])

    # Alternative estimate shown alongside NPC as a range (no census since 2006).
    pop_alt = {}
    with open(REF / "worldpop_v3_states_2025.csv") as fh:
        for row in csv.DictReader(fh):
            sid = state_id(row["statename"])
            if sid:
                pop_alt[sid] = round(float(row["population"]))

    bir_pilot, bir_reports = load_bir()

    latest_dom = max(dom)
    latest_ext = max(ext)
    fx_ext = tot.get(latest_ext, {}).get("usd_ngn")

    # ---- Per-state ----------------------------------------------------------------
    year_of = lambda m: int(m[:4])  # noqa: E731
    last12 = [r["shared_month"] for r in months][-12:]
    states_out = []
    lga_index = []
    for sid, name, n_lga, zone in STATES:
        faac = []
        lga_monthly = []
        # Canonical council list: per position, the most common valid spelling across reports
        # (a merged PDF cell can turn one month's name into a block of numbers).
        lists = [[x["name"] for x in r["lgas"] if x["state"] == sid] for r in months]
        lists = [l for l in lists if len(l) == n_lga]
        canon = []
        for i in range(n_lga):
            names_i = [l[i] for l in lists if re.search(r"[A-Za-z]{3}", l[i]) and not re.search(r"\d", l[i])]
            canon.append(max(set(names_i), key=lambda n: (names_i.count(n), n)) if names_i else lists[-1][i])
        lgas = [{"id": slug(n), "name": n.title(), "monthly": []} for n in canon]
        for r in months:
            st = r["states"].get(sid)
            if st:
                row = {"m": r["shared_month"], "rm": r["revenue_month"], **{k: st.get(k) for k in (
                    "statutory", "derivation", "external_debt", "ispo", "other_deductions",
                    "vat_gross", "total_gross", "total_net")}}
                # Ecology, exchange gain, EMTL, augmentation, solid minerals: whatever else is in the gross.
                parts = [row["statutory"], row["vat_gross"], row["total_gross"]]
                row["other"] = (row["total_gross"] - row["statutory"] - (row["derivation"] or 0) - row["vat_gross"]
                                if None not in parts else None)
                faac.append(row)
            if sid in r["lga_summary"]:
                lga_monthly.append({"m": r["shared_month"], "net": r["lga_summary"][sid]})
            councils = [x for x in r["lgas"] if x["state"] == sid]
            detail_ok = not any(mm[0] == sid for mm in r["qa"]["lga_mismatches"])
            for pos, j in enumerate(match_councils(canon, [x["name"] for x in councils])):
                if j is not None:
                    lgas[j]["monthly"].append({"m": r["shared_month"], "net": councils[pos]["net"], "ok": detail_ok})

        def avg_vat(series, pred):
            vals = [x["vat_gross"] for x in series if x.get("rm") and pred(x["rm"]) and x.get("vat_gross") is not None]
            return sum(vals) / len(vals) if vals else None

        def total(series, key, pred):
            vals = [x[key] for x in series if pred(x["m"]) and x.get(key) is not None]
            return sum(vals) if vals else None

        dom_series = [{"as_at": k, "naira": v["naira"].get(sid), "source": dmo_url(v["file"])}
                      for k, v in sorted(dom.items()) if v["naira"].get(sid) is not None]
        ext_series = [{"as_at": k, "usd": v["usd"].get(sid),
                       "naira": (v["usd"][sid] * tot[k]["usd_ngn"]) if k in tot and tot[k]["usd_ngn"] and sid in v["usd"] else None,
                       "usd_ngn": tot.get(k, {}).get("usd_ngn"), "source": dmo_url(v["file"])}
                      for k, v in sorted(ext.items()) if v["usd"].get(sid) is not None]

        y = igr_years[-1]
        igr_y = (igr.get(y, {}).get(sid) or {}).get("total")
        faac_y = total(faac, "total_gross", lambda m: year_of(m) == y)
        lga_y = total(lga_monthly, "net", lambda m: year_of(m) == y)
        dom_latest = dom[latest_dom]["naira"].get(sid)
        ext_latest_usd = ext[latest_ext]["usd"].get(sid)
        ext_latest = ext_latest_usd * fx_ext if ext_latest_usd is not None and fx_ext else None
        debt_total = (dom_latest or 0) + (ext_latest or 0) if (dom_latest is not None or ext_latest is not None) else None
        p = pop.get(sid)
        metrics = {
            "year": y,
            "faac_year": faac_y, "igr_year": igr_y,
            "faac_dependency": faac_y / (faac_y + igr_y) if faac_y and igr_y else None,
            "lga_faac_year": lga_y,
            "faac_12m": total(faac, "total_gross", lambda m: m in last12),
            "faac_net_12m": total(faac, "total_net", lambda m: m in last12),
            "debt_deductions_12m": total(faac, "external_debt", lambda m: m in last12),
            "lga_faac_12m": total(lga_monthly, "net", lambda m: m in last12),
            "debt_domestic": dom_latest, "debt_external": ext_latest, "debt_external_usd": ext_latest_usd,
            "debt_total": debt_total,
            "debt_to_revenue": debt_total / (faac_y + igr_y) if debt_total and faac_y and igr_y else None,
            "population": p,
            "faac_per_capita_12m": (total(faac, "total_gross", lambda m: m in last12) or 0) / p if p and faac else None,
            "igr_per_capita": igr_y / p if p and igr_y else None,
            "statutory_12m": total(faac, "statutory", lambda m: m in last12),
            "derivation_12m": total(faac, "derivation", lambda m: m in last12),
            "vat_12m": total(faac, "vat_gross", lambda m: m in last12),
            "other_12m": total(faac, "other", lambda m: m in last12),
            "vat_avg_old_law": avg_vat(faac, lambda rm: "2025-01" <= rm < NEW_VAT_LAW),
            "vat_avg_new_law": avg_vat(faac, lambda rm: rm >= NEW_VAT_LAW),
            "debt_per_capita": debt_total / p if p and debt_total else None,
        }
        states_out.append({
            "id": sid, "name": name, "zone": zone, "lga_count": n_lga, "population": p,
            "population_range": {"npc_2022": p, "worldpop_2025": pop_alt.get(sid)},
            "metrics": metrics,
            "faac": faac, "lga_faac": lga_monthly,
            "igr": [{"year": yy, **(igr[yy].get(sid) or {})} for yy in igr_years if igr[yy].get(sid)],
            "debt": {"domestic": dom_series, "external": ext_series},
            "spending": {
                "tracked": sid in bir_pilot,
                "reports": [{"period": r["period"], "source": r["source"], "notes": r.get("notes", []),
                             "unreadable": bool(r.get("unreadable")), "rows": r["rows"]} for r in bir_reports.get(sid, [])],
                "latest": bir_metrics(bir_reports.get(sid, [])),
                "note": BIR_NOTES.get(sid),
            },
        })
        for l in lgas:
            l["total_12m"] = sum(x["net"] for x in l["monthly"] if x["m"] in last12)
            l["months_reported"] = len(l["monthly"])
        lgas.sort(key=lambda l: l["name"])
        (OUT / "lgas" / f"{sid}.json").write_text(json.dumps({"state": sid, "lgas": lgas}))
        lga_index.extend({"state": sid, "id": l["id"], "name": l["name"], "total_12m": l["total_12m"]} for l in lgas)

    # ---- QA flags surfaced in the UI ---------------------------------------
    for r in months:
        for sid, got, expected in r["qa"]["lga_mismatches"]:
            qa.append({
                "kind": "source_inconsistency", "month": r["shared_month"], "state": sid,
                "message": (f"OAGF's council-level rows for this state sum to ₦{got/1e9:,.2f}bn, "
                            f"but the same document's state summary shows ₦{expected/1e9:,.2f}bn."),
                "source": r["url"],
            })

    # ---- National -----------------------------------------------------------
    nat_faac = national_faac(months)
    debt_q = [{"as_at": k, "total": v["total_naira"], "fgn_domestic": v["fgn_domestic_naira"],
               "states_domestic": v["states_domestic_naira"], "external": v["external_naira"],
               "usd_ngn": v["usd_ngn"], "source": dmo_url(v["file"])}
              for k, v in sorted(tot.items()) if k and k >= "2023-06-30"]
    for d in debt_q:
        if d["as_at"] in ext and d["usd_ngn"]:
            d["states_external"] = sum(ext[d["as_at"]]["usd"].values()) * d["usd_ngn"]
    national = {
        "faac_monthly": nat_faac,
        "revenue_mix": revenue_mix(months),
        "spending_pilot": bir_pilot,
        "new_vat_law_from": NEW_VAT_LAW,
        "debt_quarterly": debt_q,
        "igr_yearly": [{"year": yy, "total": sum((v.get("total") or 0) for v in igr[yy].values())} for yy in igr_years],
        "population": sum(pop.values()),
        "last12": last12,
    }

    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    meta = {
        "generated_at": now,
        "coverage": {
            "faac": {"from": months[0]["shared_month"], "to": months[-1]["shared_month"], "months": len(months)},
            "debt_domestic_latest": latest_dom, "debt_external_latest": latest_ext, "fx_usd_ngn": fx_ext,
            "igr_years": igr_years,
        },
        "sources": [
            {"id": "oagf", "name": "Office of the Accountant-General of the Federation — monthly FAAC disbursement reports",
             "url": "https://oagf.gov.ng/publications/faac-report/", "covers": "Federation Account allocations to FG, 36 states, 774 LGCs; deductions at source"},
            {"id": "dmo", "name": "Debt Management Office — sub-national and total public debt",
             "url": "https://www.dmo.gov.ng/debt-profile/sub-national-debts", "covers": "Domestic (quarterly) and external (half-yearly, USD) debt per state; CBN rate used"},
            {"id": "nbs", "name": "National Bureau of Statistics — state Internally Generated Revenue",
             "url": "https://microdata.nigerianstat.gov.ng/index.php/catalog/170", "covers": "IGR per state by tax type, 2019 onward"},
            {"id": "npc", "name": "NPC population projections (2022) via OCHA HDX COD-PS",
             "url": "https://data.humdata.org/dataset/cod-ps-nga", "covers": "State population for per-capita figures"},
            {"id": "bir", "name": "State Budget Implementation Reports, from each state's own website or BudgIT's OpenStates archive of them",
             "url": "", "covers": "Quarterly actual personnel (wage bill), overhead and capital spending vs approved budget"},
            {"id": "grid3", "name": "GRID3 boundaries via geoBoundaries (CC BY 4.0)",
             "url": "https://www.geoboundaries.org/", "covers": "State and LGA boundaries for maps"},
        ],
        "qa": qa,
        "igr_source_file": Path(igr_file).name,
    }

    (OUT / "states.json").write_text(json.dumps(states_out))
    (OUT / "national.json").write_text(json.dumps(national))
    (OUT / "lga_index.json").write_text(json.dumps(lga_index))
    (OUT / "meta.json").write_text(json.dumps(meta, indent=1))
    news_file = RAW / "news" / "news.json"
    (OUT / "news.json").write_text(news_file.read_text() if news_file.exists() else "[]")
    geo.build(REF, OUT, {sid: [l["name"] for l in json.loads((OUT / "lgas" / f"{sid}.json").read_text())["lgas"]] for sid, *_ in STATES})
    write_data_notes(states_out, qa)
    # Read by the refresh workflow to decide whether to start a macOS runner for OCR.
    (RAW / "ocr_pending.json").write_text(json.dumps(OCR_PENDING))
    print(f"months={len(months)} states={len(states_out)} lgas={len(lga_index)} qa_flags={len(qa)}")


def write_data_notes(states_out, qa):
    """Everything we noticed while reading the sources, for the team rather than the site: reports we
    couldn't read, figures we had to derive, and documents that contradict themselves."""
    lines = ["# Data notes", "", "Written by pipeline/build.py on every run. Not shown on the site.", ""]
    for s in states_out:
        sp, items = s["spending"], []
        if sp["note"]:
            items.append(sp["note"])
        if sp["tracked"] and not sp["latest"] and not sp["note"]:
            items.append("No readable Budget Implementation Report.")
        for r in sp["reports"]:
            src = f" ({r['source']})" if r["source"] else ""
            for n in r["notes"]:
                items.append(f"{r['period']}: {n}{src}")
        items += [f"FAAC {q['month']}: {q['message']} ({q['source']})" for q in qa if q["state"] == s["id"]]
        if items:
            lines += [f"## {s['name']}", ""] + [f"- {i}" for i in items] + [""]
    (ROOT / "data" / "data_notes.md").write_text("\n".join(lines))


if __name__ == "__main__":
    build()
