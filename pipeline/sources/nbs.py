"""NBS state-level Internally Generated Revenue (IGR), from the NBS microdata catalog.

Catalog: https://microdata.nigerianstat.gov.ng/index.php/catalog/170 (IGR_DATA_2019_<year>.xlsx)
One sheet per year (2019-2021 share one sheet with year-grouped columns).
"""
import re
import sys
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import state_id  # noqa: E402

CATALOG = "https://microdata.nigerianstat.gov.ng/index.php/catalog/170/related-materials"

_FIELDS = {
    "paye": "paye", "direct assessment": "direct_assessment", "road tax": "road_taxes",
    "road taxes": "road_taxes", "stamp duties": "stamp_duties", "capital gain tax": "capital_gains_tax",
    "capital gains tax": "capital_gains_tax", "withholding tax": "withholding_tax",
    "other tax": "other_taxes", "other taxes": "other_taxes", "lga revenue": "lga_revenue",
    "total tax": "tax", "mdas revenue": "mdas", "total": "total",
}


def _num(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace(",", "")
    if s in ("-", ""):
        return 0.0
    try:
        return float(s)
    except ValueError:
        return None


def parse_xlsx(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    out = {}  # year -> state -> fields
    for ws in wb.worksheets:
        rows = list(ws.iter_rows(values_only=True))
        if re.fullmatch(r"\d{4}-\d{4}", ws.title.strip()):
            years = [c for c in rows[0] if isinstance(c, int)]
            for r in rows[2:]:
                sid = state_id(str(r[1])) if r[1] else None
                if not sid:
                    continue
                for i, y in enumerate(years):
                    tax, other, total = (_num(x) for x in r[2 + 3 * i: 5 + 3 * i])
                    out.setdefault(y, {})[sid] = {"tax": tax, "mdas": other, "total": total}
            continue
        year = int(re.search(r"\d{4}", ws.title).group())
        hdr_i = next(i for i, r in enumerate(rows) if any(str(c or "").strip().upper() in ("STATE", "JURISDICTION") for c in r))
        cols = {}
        for j, c in enumerate(rows[hdr_i]):
            key = _FIELDS.get(re.sub(r"\s+", " ", str(c or "")).strip().lower())
            if key:
                cols[key] = j
        name_col = next(j for j, c in enumerate(rows[hdr_i]) if str(c or "").strip().upper() in ("STATE", "JURISDICTION"))
        for r in rows[hdr_i + 1:]:
            sid = state_id(str(r[name_col])) if r[name_col] else None
            if sid:
                out.setdefault(year, {})[sid] = {k: _num(r[j]) for k, j in cols.items()}
    return out


if __name__ == "__main__":
    d = parse_xlsx(sys.argv[1])
    for y in sorted(d):
        tot = sum((v.get("total") or 0) for v in d[y].values())
        print(y, len(d[y]), f"{tot / 1e12:.3f}trn", "lagos", round((d[y].get("lagos", {}).get("total") or 0) / 1e9, 1))
