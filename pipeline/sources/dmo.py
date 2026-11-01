"""Debt Management Office: subnational domestic & external debt, and national totals.

Discovery is via the DMO's own RSS feeds, so new quarters are picked up automatically:
  https://www.dmo.gov.ng/debt-profile/sub-national-debts?format=rss
  https://www.dmo.gov.ng/debt-profile/total-public-debt?format=rss
"""
import re
import sys
from pathlib import Path

import pdfplumber

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import parse_money, state_id  # noqa: E402

FEEDS = {
    "subnational": "https://www.dmo.gov.ng/debt-profile/sub-national-debts?format=rss",
    "total": "https://www.dmo.gov.ng/debt-profile/total-public-debt?format=rss",
}
_MONTHS = {"march": "03-31", "june": "06-30", "september": "09-30", "december": "12-31"}


def as_at(text):
    t = re.sub(r"[\s\-]+", " ", text).lower()
    m = re.search(r"(march|june|september|december)\s+3[01],?\s*(\d{4})", t)
    if m:
        return f"{m.group(2)}-{_MONTHS[m.group(1)]}"
    m = re.search(r"q4\s*-?\s*(\d{4})", t)
    return f"{m.group(1)}-12-31" if m else None


def _lines(path):
    with pdfplumber.open(path) as pdf:
        return "\n".join(pg.extract_text() or "" for pg in pdf.pages)


def parse_domestic(path):
    text = _lines(path)
    out = {}
    for line in text.splitlines():
        m = re.match(r"^\s*\d+\s+([A-Za-z][A-Za-z ()\-]+?)\s+(\d[\d,\s]*(?:\.\d{2})?)\s*$", line)
        if not m:
            continue
        name = re.sub(r"\s*\(FCT\)", "", m.group(1))
        if state_id(name):
            out[state_id(name)] = float(re.sub(r"[\s,]", "", m.group(2)))
    total = re.search(r"Total\s+([\d,\s]+\.\d{2})", text)
    return {"as_at": as_at(Path(path).name) or as_at(text), "naira": out,
            "total": parse_money(total.group(1)) if total else None}


def parse_external(path):
    """External debt is reported in USD; the state total is the last number on each row."""
    text = _lines(path)
    out = {}
    for line in text.splitlines():
        m = re.match(r"^\s*\d+\s*([A-Za-z][A-Za-z \-]+?)\s+([\d ,.\-]+)$", line)
        if not m or not state_id(m.group(1)):
            continue
        nums = re.findall(r"\d[\d ,]*\.\d{2}", m.group(2))
        if nums:
            out[state_id(m.group(1))] = parse_money(nums[-1])
    return {"as_at": as_at(Path(path).name) or as_at(text), "usd": out}


def parse_total(path):
    text = _lines(path)
    rate = re.search(r"US\$1\s*/\s*N\s*([\d,]+\.\d+)", text)
    total = re.search(r"Total Public Debt\s*\(A\+B\)\s+([\d,]+\.\d+)\s+([\d,]+\.\d+)", text)
    states_dom = re.search(r"Total Domestic Debt.*?States\s*&\s*FCT\s+([\d,]+\.\d+)\s+([\d,]+\.\d+)", text, re.S)
    fgn_dom = re.search(r"Total Domestic Debt.*?FGN Only\s+([\d,]+\.\d+)\s+([\d,]+\.\d+)", text, re.S)
    ext = re.search(r"Total External Debt\s+([\d,]+\.\d+)\s+([\d,]+\.\d+)", text)
    m = lambda g, i: float(g.group(i).replace(",", "")) * 1e6 if g else None  # noqa: E731
    usd_ngn = float(rate.group(1).replace(",", "")) if rate else None
    if usd_ngn is None and ext:
        usd_ngn = round(m(ext, 2) / m(ext, 1), 4)  # implied rate from the external debt row
    return {
        "as_at": as_at(Path(path).name) or as_at(text), "usd_ngn": usd_ngn,
        "total_naira": m(total, 2), "external_naira": m(ext, 2),
        "fgn_domestic_naira": m(fgn_dom, 2), "states_domestic_naira": m(states_dom, 2),
    }


if __name__ == "__main__":
    for f in sys.argv[1:]:
        if "external" in f:
            r = parse_external(f); print(f[-60:], r["as_at"], len(r["usd"]), round(sum(r["usd"].values()) / 1e6, 1), "m USD")
        elif "total-public" in f or "tpd" in f:
            print(f[-60:], parse_total(f))
        else:
            r = parse_domestic(f); print(f[-60:], r["as_at"], len(r["naira"]), round(sum(r["naira"].values()) / 1e9, 1), r["total"] and round(r["total"] / 1e9, 1))
