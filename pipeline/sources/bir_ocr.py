"""Read a Budget Implementation Summary that a state pasted into its report as a picture.

Uses macOS's own text recognition (Vision), which reads these narrow-font tables exactly where
Tesseract misread digits (52,995… as 57,095…). It only runs on a Mac: locally, or on the
GitHub macOS runner the refresh workflow starts when a picture table is waiting.

Nothing is trusted on OCR alone. Every row prints its budget, the amount used so far and the
balance left, and budget - used = balance to the kobo; a misread digit breaks that, so only rows
that balance are kept. The quarter column is checked through the table's own sums (salaries +
other recurrent = recurrent spending, and so on).
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

DPI = 300
SRC = Path(__file__).with_name("vision_ocr.swift")
BIN = Path.home() / ".cache" / "stateof" / "vision_ocr"

LABELS = {
    "faac": r"SHARE\s*OF\s*FAAC",
    "igr": r"INDEPENDENT\s*REVENUE",
    "aid_grants": r"AID\s*AND\s*GRANTS",
    "recurrent_revenue": r"^\W*Recurrent\s*Revenue",
    "personnel": r"PERSONNEL\s*COST",
    "other_recurrent": r"OTHER\s*RECURRENT\s*COSTS",
    "overhead": r"OVERHEAD\s*COST",
    "other_2203": r"OTHER\s*RECURRENT\s*\(?\s*2203",
    "recurrent_expenditure": r"^\W*Recurrent\s*Expenditure",
    "capital": r"^\W*(?:23\s*-\s*)?Capital\s*Expenditure",  # the "23 -" line repeats the heading's figures
    "total_revenue": r"Total\s*Revenue",
    "total_expenditure": r"Total\s*Expenditure",
}
# Parts that must add up, used to check the quarter column (which has no balance of its own).
SUMS = [("recurrent_revenue", ("faac", "igr")),
        ("recurrent_expenditure", ("personnel", "other_recurrent")),
        ("other_recurrent", ("overhead", "other_2203")),
        ("total_expenditure", ("recurrent_expenditure", "capital"))]
# Commas and full stops are sometimes swapped in recognition; the balance check confirms the digits.
_AMOUNT = re.compile(r"^-?\d{1,3}(?:[,.]\d{3})*[.,]\d{2}$")


def available():
    if sys.platform != "darwin":
        return False
    if not BIN.exists() or BIN.stat().st_mtime < SRC.stat().st_mtime:
        if not shutil.which("swiftc"):
            return False
        BIN.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["swiftc", "-O", str(SRC), "-o", str(BIN)], check=True, capture_output=True)
    return True


def _clean(t):
    return t.replace(" ", "")


def _kobo(s):
    digits = re.sub(r"\D", "", s)
    return int(digits)


def _table_image(page):
    imgs = [i for i in page.images if i["width"] > 200]
    if not imgs:
        return None
    k = DPI / 72
    box = (min(i["x0"] for i in imgs) * k, min(i["top"] for i in imgs) * k,
           max(i["x1"] for i in imgs) * k, max(i["bottom"] for i in imgs) * k)
    return page.to_image(resolution=DPI).original.convert("RGB").crop(tuple(int(v) for v in box))


def _recognise(img):
    with tempfile.NamedTemporaryFile(suffix=".png") as f:
        img.save(f.name)
        out = subprocess.run([str(BIN), f.name], capture_output=True, text=True, timeout=300, check=True).stdout
    items = []
    for line in out.splitlines():
        p = line.split("\t", 4)
        if len(p) == 5 and p[4].strip():
            items.append({"x0": float(p[0]), "y0": float(p[1]), "x1": float(p[2]), "y1": float(p[3]), "text": p[4].strip()})
    return items


def _cells(amounts, cols, lab):
    mid, h = (lab["y0"] + lab["y1"]) / 2, lab["y1"] - lab["y0"]
    cells = [None] * len(cols)
    for a in amounts:
        if abs((a["y0"] + a["y1"]) / 2 - mid) < h * 0.6:
            c = min(range(len(cols)), key=lambda j: abs(cols[j] - a["x1"]))
            if abs(cols[c] - a["x1"]) < 0.02:
                cells[c] = _kobo(a["text"])
    return cells


def _reread_row(img, lab, first, cols):
    W, H = img.size
    pad = (lab["y1"] - lab["y0"]) * 0.5
    box = (int(first * W) - 10, int((lab["y0"] - pad) * H), W, int((lab["y1"] + pad) * H))
    strip = img.crop(box)
    strip = strip.resize((strip.width * 2, strip.height * 2))
    sx = (box[2] - box[0]) / W
    found = []
    for i in _recognise(strip):
        t = _clean(i["text"])
        if _AMOUNT.match(t):  # back to whole-table coordinates
            found.append({"x0": box[0] / W + i["x0"] * sx, "x1": box[0] / W + i["x1"] * sx, "y0": lab["y0"], "y1": lab["y1"], "text": t})
    return _cells(found, cols, lab)


def _balanced(cells, has_revised):
    """The row as figures if budget - used = balance (to a kobo: the spreadsheet behind the report rounds
    each figure it displays). Some reports measure the balance from the original budget even when
    they print a revised one, so either budget may be the one it balances against."""
    ytd, bal = cells[-2], cells[-1]
    budgets = [b for b in (cells[:2] if has_revised else cells[:1]) if b is not None]
    if ytd is None and bal is not None and bal in budgets:
        ytd = 0  # a dash: nothing used, the whole budget is the balance
    if ytd is None or bal is None:
        return None
    if not any(abs(abs(b - ytd) - bal) <= 1 for b in budgets):
        return None
    quarter = cells[-3]  # unrecognised (often a dash) stays blank rather than claiming ₦0
    orig = cells[0] if cells[0] is not None else cells[1]  # unreadable original: the revised figure stands in
    return {"approved": orig / 100, "revised": cells[1] / 100 if has_revised and cells[1] is not None else None,
            "quarter": quarter / 100 if quarter is not None else None, "ytd": ytd / 100}


def read_table(page):
    """{key: {approved, revised, quarter, ytd}}, has_revised, notes, (year, quarter) from the header."""
    img = _table_image(page)
    if img is None:
        return {}, False, ["no picture found on the table page"], None
    items = _recognise(img)
    amounts = [{**i, "text": _clean(i["text"])} for i in items if _AMOUNT.match(_clean(i["text"]))]
    if not amounts:
        return {}, False, ["no figures recognised"], None
    # Columns: figures are right-aligned, so their right edges line up.
    edges = sorted(i["x1"] for i in amounts)
    cols, group = [], [edges[0]]
    for e in edges[1:]:
        if e - group[-1] > 0.02:
            cols.append(group)
            group = []
        group.append(e)
    cols.append(group)
    cols = [sum(g) / len(g) for g in cols if len(g) >= 4]
    # budget, [revised], quarter, year to date, balance (the % column has no amounts)
    if len(cols) not in (4, 5):
        return {}, False, [f"found {len(cols)} amount columns, expected 4 or 5"], None
    has_revised = len(cols) == 5
    first = min(i["x0"] for i in amounts)
    labels = sorted((i for i in items if i["x1"] < first), key=lambda i: i["y0"])

    rows, notes = {}, []
    for lab in labels:
        key = next((k for k, pat in LABELS.items() if k not in rows and re.search(pat, lab["text"], re.I)), None)
        if key is None:
            continue
        cells = _cells(amounts, cols, lab)
        row = _balanced(cells, has_revised)
        if row is None:
            # Recognition sometimes misreads a cell (even upside down); read this row's strip on its own.
            row = _balanced(_reread_row(img, lab, first, cols), has_revised)
        if row is None:
            notes.append(f"{key}: OCR row did not balance (budget - used != balance); left out")
            continue
        rows[key] = row

    for total, parts in SUMS:
        group = [k for k in (total, *parts) if k in rows]
        blank = [k for k in group if rows[k]["quarter"] is None]
        if len(group) == 3 and len(blank) == 1:  # one unrecognised quarter cell: the sum fixes it
            k = blank[0]
            known = sum(rows[p]["quarter"] for p in parts if p != k)
            rows[k]["quarter"] = round(rows[total]["quarter"] - known if k != total else known, 2)
            notes.append(f"{k}: quarter figure not recognised; derived from the table's own sum")
        elif total in rows and all(p in rows for p in parts) and all(rows[k]["quarter"] is not None for k in (total, *parts)):
            q = round(sum(rows[p]["quarter"] for p in parts) * 100)
            if abs(q - round(rows[total]["quarter"] * 100)) > 1:
                for k in (total, *parts):
                    rows[k]["quarter"] = None
                notes.append(f"quarter column: {' + '.join(parts)} != {total}; those quarter figures left out")
    m = re.search(r"(20\d\d)\s*Q([1-4])\s*Perf", " ".join(i["text"] for i in items), re.I)
    return rows, has_revised, notes, (int(m.group(1)), int(m.group(2))) if m else None
