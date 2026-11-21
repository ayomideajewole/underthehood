"""State Budget Implementation Reports (BIR): quarterly actual revenue and spending.

Most states publish these in the national template (an SFTAS legacy), which opens with
"Table 1: Budget Implementation Summary": approved budget vs actual for the quarter and
year to date, by economic classification. That one table gives the wage bill (personnel
cost), overheads, capital spending, FAAC and IGR receipts and budget performance.
"""
import re
import sys
from pathlib import Path

import pdfplumber

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# Amounts end in two decimals; PDF extraction scatters spaces inside them ("1 95,041.60").
_AMOUNT = re.compile(r"(?<![\d.])(\d[\d ,]*?\.\d{2})(?!\d)|(?<=\s)(-)(?=\s|$)")

ROWS = {
    "faac": r"^11\s*-\s*GOVERNMENT SHARE OF FAAC",
    "igr": r"^12\s*-\s*INDEPENDENT REVENUE",
    "aid_grants": r"^13\s*-\s*AID AND GRANTS",
    "recurrent_revenue": r"^Recurrent Revenue",
    "personnel": r"^21\s*-?\s*PERSONNEL COST",
    "other_recurrent": r"^22\s*-?\s*OTHER RECURRENT",
    "overhead": r"^2202\s*-?\s*OVERHEAD",
    "other_2203": r"^OTHER RECURRENT\s*\(2203",
    "recurrent_expenditure": r"^Recurrent Expenditure",
    "capital": r"^Capital Expenditure",
    "total_revenue": r"^Total Revenue",
    "total_expenditure": r"^Total Expenditure",
}


def _amounts(line):
    out = []
    for m in _AMOUNT.finditer(line):
        out.append(0.0 if m.group(2) else float(m.group(1).replace(" ", "").replace(",", "")))
    return out


def _period(text, name):
    t = re.sub(r"\s+", " ", text)
    y = re.search(r"\b(20\d\d)\b", t) or re.search(r"(20\d\d)", name)
    q = (re.search(r"\b20\d\d\s*Q([1-4])\b", t) or re.search(r"\bQ([1-4])\s*,?\s*20\d\d", t)
         or re.search(r"Quarter\s*([1-4])", t, re.I) or re.search(r"Q([1-4])", name, re.I))
    words = {"first": 1, "second": 2, "third": 3, "fourth": 4}
    if not q:
        w = re.search(r"\b(first|second|third|fourth)\s+quarter", t, re.I)
        return (int(y.group(1)) if y else None), (words[w.group(1).lower()] if w else None)
    return (int(y.group(1)) if y else None), int(q.group(1))


def _rebuild_text(page):
    """Some reports place every character separately (letter-spaced), which scrambles normal
    extraction. Rebuild lines by grouping characters on the same baseline, left to right."""
    rows = {}
    for c in page.chars:
        rows.setdefault(round(c["top"] / 2.5), []).append(c)
    lines = []
    for k in sorted(rows):
        out, prev = "", None
        for c in sorted(rows[k], key=lambda c: c["x0"]):
            if prev is not None and c["x0"] - prev["x1"] > 2.2:
                out += " "
            out += c["text"]
            prev = c
        lines.append(out.strip())
    return "\n".join(lines)


def _read_rows(text):
    header = text[: text.find("Opening Balance")] if "Opening Balance" in text else text[:800]
    has_revised = bool(re.search(r"Revised\s+Budget", header, re.I))
    rows = {}
    for line in text.splitlines():
        line = line.strip()
        for key, pat in ROWS.items():
            m = re.match(pat, line, re.I)
            if key in rows or not m:
                continue
            rest = line[m.end():]
            # Only read numbers after the label ("21 - ... (INCLUDING 2201 ...)").
            if "(" in rest[:40]:
                rest = re.sub(r"^[^(]*?\([^)]*\)", "", rest)
            nums = _amounts(rest)
            need = 5 if has_revised else 4  # budget(s), quarter, ytd, balance
            if len(nums) == need - 1:
                # The label overprinted the budget figure; keep the actuals and let _repair recover it.
                nums = [None] + nums
            if len(nums) < need:
                continue
            rows[key] = {"approved": nums[0], "revised": nums[1] if has_revised else None,
                         "quarter": nums[-3], "ytd": nums[-2]}
    return rows, has_revised


def _implausible(r):
    # A label overprinting the first number leaves a fragment like 175,406.00 as the "budget";
    # letter-spaced tables can drop leading digits (Abia: 3.9bn "budget", 41.6bn spent).
    # Spending four times a line's budget does not happen in these reports.
    if r["approved"] is None:
        return True
    ref = max(r["revised"] or 0, r["ytd"], r["quarter"])
    return ref > 0 and r["approved"] < ref * 0.25


def _repair(rows, has_revised, page):
    notes = []
    bad = [k for k, r in rows.items() if _implausible(r)]
    if not bad:
        return notes
    rebuilt, _ = _read_rows(_rebuild_text(page))
    # Accounting identities let us recover a garbled budget figure exactly.
    identities = {
        "personnel": ("recurrent_expenditure", "other_recurrent"),
        "other_recurrent": ("recurrent_expenditure", "personnel"),
    }
    # other recurrent (22) = overheads (2202) + other recurrent (2203-2209): fix it first so personnel can follow.
    if "other_recurrent" in bad and all(k in rows and k not in bad for k in ("overhead", "other_2203")):
        rows["other_recurrent"]["approved"] = rows["overhead"]["approved"] + rows["other_2203"]["approved"]
        notes.append("other_recurrent: original budget garbled in the PDF; derived as overhead plus other (2203-2209)")
        bad.remove("other_recurrent")
    for k in sorted(bad, key=lambda k: k != "other_recurrent"):
        total, other = identities.get(k, (None, None))
        if total in rows and other in rows and rows[total]["approved"] and rows[other]["approved"] is not None \
                and other not in bad:
            rows[k]["approved"] = rows[total]["approved"] - rows[other]["approved"]
            notes.append(f"{k}: original budget garbled in the PDF; derived as {total} minus {other}")
        elif k in rebuilt and not _implausible(rebuilt[k]):
            rows[k] = rebuilt[k]
        elif has_revised and rows[k]["revised"]:
            rows[k]["approved"] = rows[k]["revised"]
            notes.append(f"{k}: original budget unreadable in the PDF; revised budget used")
        else:
            rows[k]["approved"] = None
            notes.append(f"{k}: budget figure unreadable in the PDF")
    return notes


def parse_pdf(path):
    """Return {"year", "quarter", "has_revised", "rows": {key: {approved, revised, quarter, ytd}}} or None."""
    image_page = None
    with pdfplumber.open(path) as pdf:
        for i, page in enumerate(pdf.pages[:40]):
            text = page.extract_text() or ""
            # The summary table's page (not the list of tables, which has dot leaders).
            if not re.search(r"Budget\s*Implementation\s*Summary", text, re.I) or re.search(r"\.{8,}", text):
                continue
            rows, has_revised = _read_rows(text)
            if "personnel" not in rows:
                text = _rebuild_text(page)
                rows, has_revised = _read_rows(text)
            if "personnel" not in rows and (page.images or len(page.chars) < 400) and image_page is None:
                # Possibly a pasted image or shapes; only conclude that if no later page has the table.
                image_page = (i, text)
            if "personnel" in rows:
                notes = _repair(rows, has_revised, page)
                year, quarter = _period(text, Path(path).name)
                return {"year": year, "quarter": quarter, "has_revised": has_revised, "page": i + 1,
                        "rows": rows, "notes": notes}
    if image_page is not None:
        i, text = image_page
        year, quarter = _period(text, Path(path).name)
        return {"year": year, "quarter": quarter, "page": i + 1, "rows": {}, "unreadable": "image",
                "notes": ["summary table is an image in the PDF (needs OCR)"]}
    return None


if __name__ == "__main__":
    for f in sys.argv[1:]:
        r = parse_pdf(f)
        if not r:
            print(Path(f).name, "NO TABLE")
            continue
        p = r["rows"]["personnel"]
        te = r["rows"].get("total_expenditure", {})
        print(f"{Path(f).name:22} {r['year']} Q{r['quarter']} p{r['page']} rows={len(r['rows'])} "
              f"personnel ytd ₦{p['ytd']/1e9:,.1f}bn of ₦{p['approved']/1e9:,.1f}bn budget | "
              f"total exp ytd ₦{te.get('ytd', 0)/1e9:,.1f}bn | missing={[k for k in ROWS if k not in r['rows']]}")
