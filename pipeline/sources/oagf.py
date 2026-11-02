"""Parse OAGF monthly FAAC disbursement PDFs (https://oagf.gov.ng/publications/faac-report/).

Each PDF contains:
  * Table I   - summary split between FGN / States / LGCs / derivation / cost of collection
  * Table III - per-state allocation with deductions (external debt, ISPO, other)
  * LGA detail - per-council net allocation, printed as two side-by-side streams
  * LGA summary - per-state totals of council allocations (used to validate the detail)

Column layouts shift from month to month (augmentation, EMTL, solid-minerals columns come
and go), so state tables are mapped by header text and LGA rows by cell position.
"""
import re
import sys
from pathlib import Path

import pdfplumber

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import STATES, clean_name, parse_money, state_id  # noqa: E402

MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august",
          "september", "october", "november", "december"]


def _period(text):
    m = re.search(r"month of\s+([A-Za-z]+),?\s*(\d{4})\s+shared\s+in\s+([A-Za-z]+)\s*,?\s*(\d{4})",
                  re.sub(r"\s+", " ", text), re.I)
    if not m:
        return None, None
    rev = f"{m.group(2)}-{MONTHS.index(m.group(1).lower()) + 1:02d}"
    shared = f"{m.group(4)}-{MONTHS.index(m.group(3).lower()) + 1:02d}"
    return rev, shared


def _classify(text):
    t = re.sub(r"\s+", " ", text[:700])
    if "Ecology" in t and ("Details of Distribution of Ecology" in t or "Distribution of Ecology" in t):
        return "ecology"
    if "Summary of Distribution of Revenue Allocation to Local Government" in t:
        return "lga_summary"
    if "Distribution of Revenue Allocation to Local Government" in t:
        return "lga_detail"
    if "Distribution of Revenue Allocation to State Governments" in t:
        return "states"
    if "Summary of Gross Revenue Allocation" in t:
        return "summary"
    return None


def _header_labels(table, first_data_row):
    """Concatenate header text per column for rows above the first data row."""
    ncol = len(table[0])
    labels = [""] * ncol
    for r in table[:first_data_row]:
        for i, c in enumerate(r):
            if c:
                labels[i] += " " + clean_name(c)
    return [l.strip().lower() for l in labels]


def parse_states_table(tables):
    rows = {}
    for tb in tables:
        data_idx = [i for i, r in enumerate(tb) if len(r) > 2 and state_id(r[1]) and parse_money(r[3]) is not None]
        if not data_idx:
            continue
        labels = _header_labels(tb, data_idx[0])

        def col(*keys):
            for i, l in enumerate(labels):
                if all(k in l for k in keys):
                    return i
            return None

        c = {
            "statutory": col("statutory allocation") if col("statutory allocation") != col("net statutory") else None,
            "derivation": col("derivation"),
            "external_debt": col("external debt"),
            "ispo": col("contractual"),
            "other_deductions": col("other deductions"),
            "net_statutory": col("net statutory"),
            "vat_gross": col("gross vat") or col("vat allocation"),
            "vat_net": col("net vat"),
            "total_gross": col("total gross"),
            "total_net": col("total net"),
        }
        # "Statutory Allocation" label also matches "Net Statutory Allocation"; take the first non-net one.
        for i, l in enumerate(labels):
            if "statutory allocation" in l and "net" not in l:
                c["statutory"] = i
                break
        for i in data_idx:
            r = tb[i]
            sid = state_id(r[1])
            rec = {k: (parse_money(r[j]) if j is not None and j < len(r) else None) for k, j in c.items()}
            if rec["total_net"] is None:
                money = [parse_money(x) for x in r if parse_money(x) is not None]
                rec["total_gross"], rec["total_net"] = money[-2], money[-1]
            rows[sid] = rec
    return rows


def parse_lga_summary(tables):
    out = {}
    for tb in tables:
        for r in tb:
            if len(r) > 2 and state_id(r[1]):
                money = [parse_money(x) for x in r[2:] if parse_money(x) is not None]
                if money:
                    out[state_id(r[1])] = money[-1]
    return out


def _cells(pages):
    """Yield row_cells as [(x0, x1, text)] for every table row on the given pages."""
    for pg in pages:
        for t in pg.find_tables():
            for row_cells, row_text in zip(t.rows, t.extract()):
                yield [(b[0], b[2], txt) for b, txt in zip(row_cells.cells, row_text)
                       if b is not None and txt is not None and txt.strip()]


def _bands(rows):
    """Councils are printed in 2 or 3 side-by-side streams. Each stream ends with a
    'Total Net Allocation' column, so those columns' right edges split the streams."""
    ends = sorted({round(x1) for row in rows for _, x1, txt in row if re.search(r"^total\s+(net\s+)?allocation", txt.strip(), re.I)})
    return ends[:-1]  # boundaries between streams


def parse_lga_streams(pages):
    """Return the council streams, left to right, each a list of (name, total_net, is_subtotal)."""
    rows = list(_cells(pages))
    edges = _bands(rows)
    band = lambda x: sum(1 for e in edges if x >= e - 1)  # noqa: E731
    streams = [[] for _ in range(len(edges) + 1)]
    for row in rows:
        current, recs = None, []
        for x0, _, txt in row:
            m = parse_money(txt)
            if m is not None:
                # An unlabeled row in another stream (e.g. a grand total) must not be
                # glued onto the council record from this stream.
                if current is not None and current[1] == band(x0):
                    current[2].append(m)
                continue
            name = clean_name(txt)
            if re.fullmatch(r"\d+", name):
                continue
            current = [name, band(x0), []]
            recs.append(current)
        for name, b, nums in recs:
            if len(nums) < 4:
                continue
            up = name.upper()
            sub = "TOTAL" in up or (up.endswith(" STATE") and state_id(name) is not None)
            streams[b].append((name, nums[-1], sub))
    return streams


def assign_lgas(stream):
    """Walk the ordered council rows and assign them to states using canonical LGA counts."""
    lgas = [r for r in stream if not r[2]]
    out, i = [], 0
    for sid, _, n, _ in STATES:
        chunk = lgas[i:i + n]
        out.extend((sid, name, val) for name, val, _ in chunk)
        i += n
    return out, len(lgas)


def parse_pdf(path):
    with pdfplumber.open(path) as pdf:
        sections, current = {}, None
        rev = shared = None
        for pg in pdf.pages:
            text = pg.extract_text() or ""
            kind = _classify(text)
            if kind:
                current = kind
                if rev is None:
                    rev, shared = _period(text)
            elif current == "states" and len(parse_states_table(pg.extract_tables())) < 5:
                # Council detail pages sometimes follow Table III without their own title.
                current = "lga_detail"
            sections.setdefault(current, []).append(pg)

        summary = {}
        for pg in sections.get("summary", [])[:1]:
            for tb in pg.extract_tables():
                for r in tb:
                    label = clean_name(" ".join(x for x in r[:2] if x))
                    money = [parse_money(x) for x in r if parse_money(x) is not None]
                    if label and money:
                        summary[re.sub(r"^\d+\s*", "", label)] = money[-1]

        states = parse_states_table([t for pg in sections.get("states", []) for t in pg.extract_tables()])
        lga_summary = parse_lga_summary([t for pg in sections.get("lga_summary", []) for t in pg.extract_tables()])
        streams = parse_lga_streams(sections.get("lga_detail", []))
        lgas, n_found = assign_lgas([r for st in streams for r in st])

    # Validate council detail against the official per-state summary.
    mismatches = []
    by_state = {}
    for sid, _, v in lgas:
        by_state[sid] = by_state.get(sid, 0) + v
    for sid, total in lga_summary.items():
        if abs(by_state.get(sid, 0) - total) > max(5.0, total * 1e-6):
            mismatches.append((sid, round(by_state.get(sid, 0), 2), total))

    return {
        "file": Path(path).name, "revenue_month": rev, "shared_month": shared,
        "summary": summary, "states": states, "lga_summary": lga_summary,
        "lgas": [{"state": s, "name": n, "net": v} for s, n, v in lgas],
        "qa": {"lga_rows": n_found, "states_rows": len(states), "lga_mismatches": mismatches},
    }


if __name__ == "__main__":
    for f in sys.argv[1:]:
        r = parse_pdf(f)
        print(r["file"], r["revenue_month"], r["shared_month"], r["qa"])


def _col_kind(label):
    l = label.lower()
    if "value added" in l or "vat" in l:
        return "vat"
    if l.startswith("statutory") or "gross statutory" in l:
        return "statutory"
    if l.strip() == "total":
        return "total"
    return "other"  # exchange gain, EMTL, augmentation, solid minerals...


def parse_table1(path):
    """Table I only (page 1): where the month's gross revenue went, split by revenue stream.

    Returns {"columns": [{"label", "kind"}], "rows": [{"label", "values": {column label: amount}}]}.
    """
    with pdfplumber.open(path) as pdf:
        page = pdf.pages[0]
        text = page.extract_text() or ""
        rev, shared = _period(text)
        for tb in page.extract_tables():
            hdr_i = next((i for i, r in enumerate(tb) if any(c and "Beneficiar" in c for c in r)), None)
            if hdr_i is None:
                continue
            labels = [clean_name(c) for c in tb[hdr_i]]
            cols = [(j, l) for j, l in enumerate(labels) if j >= 2 and l]
            rows, pending = [], ""
            for r in tb[hdr_i + 1:]:
                label = clean_name(" ".join(c for c in r[:2] if c))
                label = re.sub(r"^\d+\s*(?=[A-Za-z0-9%])", "", label) if not label.startswith("13%") else label
                values = {l: parse_money(r[j]) for j, l in cols if j < len(r) and parse_money(r[j]) is not None}
                if not values:
                    pending = (pending + " " + label).strip()  # label wrapped onto its own row
                    continue
                rows.append({"label": (pending + " " + label).strip(), "values": values})
                pending = ""
            return {"revenue_month": rev, "shared_month": shared,
                    "columns": [{"label": l, "kind": _col_kind(l)} for _, l in cols], "rows": rows}
    return {"revenue_month": rev, "shared_month": shared, "columns": [], "rows": []}
