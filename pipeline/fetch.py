"""Discover and download new source documents. Safe to run repeatedly (skips files already on disk).

    python pipeline/fetch.py            # official documents + news
    python pipeline/fetch.py --no-news

Discovery uses each agency's own machine-readable listing:
  OAGF  - WordPress media API (every FAAC disbursement PDF ever uploaded)
  DMO   - RSS feeds for sub-national and total public debt
  NBS   - microdata catalog 170 (IGR workbook, replaced when a newer year appears)
  BIR   - each state's own site and BudgIT's OpenStates archive, per data/reference/state_budget_sources.csv
"""
import json
import re
import sys
import zipfile
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
UA = {"User-Agent": "Mozilla/5.0 (compatible; StateOf/0.1; civic fiscal transparency)"}
OAGF_MEDIA = "https://oagf.gov.ng/wp-json/wp/v2/media?search=Disbursement&per_page=100&page={p}&_fields=source_url,date"
DMO_FEEDS = [
    "https://www.dmo.gov.ng/debt-profile/sub-national-debts?format=rss",
    "https://www.dmo.gov.ng/debt-profile/total-public-debt?format=rss",
]
NBS_CATALOG = "https://microdata.nigerianstat.gov.ng/index.php/catalog/170/related-materials"
SINCE_YEAR = 2024


def get(url, **kw):
    r = requests.get(url, headers=UA, timeout=60, **kw)
    r.raise_for_status()
    return r


def save(url, dest):
    if dest.exists() and dest.stat().st_size > 0:
        return False
    data = get(url).content
    if not data.startswith(b"%PDF") and dest.suffix == ".pdf":
        print("skip (not a PDF):", url)
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    print("new:", dest.relative_to(ROOT))
    return True


def fetch_oagf():
    media = []
    for p in range(1, 6):
        r = requests.get(OAGF_MEDIA.format(p=p), headers=UA, timeout=60)
        if r.status_code != 200:
            break
        page = r.json()
        if not isinstance(page, list) or not page:
            break
        media.extend(page)
    (RAW / "oagf").mkdir(parents=True, exist_ok=True)
    (RAW / "oagf" / "media.json").write_text(json.dumps(media, indent=1))
    for m in media:
        u = m["source_url"]
        y = re.search(r"-(20\d\d)", Path(u).stem)
        if y and int(y.group(1)) >= SINCE_YEAR:
            save(u, RAW / "oagf" / Path(u).name)


def fetch_dmo():
    for feed in DMO_FEEDS:
        xml = get(feed).text
        for u in re.findall(r'<enclosure url="([^"]+)"', xml):
            m = re.search(r"/(\d+-[^/]+)/file$", u)
            if m:
                save(u, RAW / "dmo" / f"{m.group(1)}.pdf")


def fetch_nbs():
    html = get(NBS_CATALOG).text
    links = sorted(set(re.findall(r'href="(https://microdata\.nigerianstat\.gov\.ng/index\.php/catalog/170/download/(\d+))"', html)),
                   key=lambda x: int(x[1]))
    if not links:
        return
    url, did = links[-1]
    dest = RAW / "nbs" / f"igr_{did}.zip"
    if save(url, dest):
        out = RAW / "nbs" / f"igr{did}"
        with zipfile.ZipFile(dest) as z:
            for n in z.namelist():  # extract only the expected files, never paths
                if re.fullmatch(r"[\w\-. ]+\.(xlsx|pdf)", Path(n).name):
                    out.mkdir(parents=True, exist_ok=True)
                    (out / Path(n).name).write_bytes(z.read(n))


BIR_SINCE = 2025
_BIR_NAME = re.compile(r"(bir|bpr|implement|performance|quarter|q[1-4])", re.I)
# Same sites also host audit reports, court statistics, LG accounts and old split capital/recurrent files.
_BIR_SKIP = re.compile(r"(audit|court|sltr|council|local.?gov|\blgs?\b|-lg-|citizi?en|town.?hall|capital-bpr|recurrent-bpr|"
                       r"approved|proposed|proposal|estimate)", re.I)


def _bir_candidates(row):
    """PDF links for one state's Budget Implementation Reports, restricted to its own domain."""
    from urllib.parse import urljoin, urlparse
    base = urlparse(row["url"]).netloc.removeprefix("www.")
    seeds = [u for u in row["seed_urls"].split("|") if u]
    urls = set(seeds)
    if row["method"] == "wp_media":
        for term in ("implementation", "performance", "BIR", "BPR", "budget"):
            r = requests.get(f"{row['url'].rstrip('/')}/wp-json/wp/v2/media", headers=UA, timeout=30,
                             params={"search": term, "per_page": 100, "_fields": "source_url"})
            if r.ok and isinstance(r.json(), list):
                urls.update(m["source_url"] for m in r.json())
    elif row["method"] == "page":
        html = get(row["url"]).text
        urls.update(urljoin(row["url"], h) for h in re.findall(r'href="([^"]+\.pdf)"', html, re.I))
    keep = []
    for u in urls:
        name = Path(urlparse(u).path).name
        year = re.search(r"(20\d\d)", u)
        if (urlparse(u).netloc.removeprefix("www.").endswith(base) and name.lower().endswith(".pdf")
                and _BIR_NAME.search(name) and not _BIR_SKIP.search(name)
                and year and int(year.group(1)) >= BIR_SINCE):
            keep.append(u)
    # Hand-listed seed URLs are always kept: some reports have uninformative file names.
    return sorted(set(keep) | set(seeds))


# BudgIT's OpenStates keeps copies of every state's reports under predictable names. Used for
# states whose own sites can't be crawled (blocked, script-built pages); the state's own copy
# of a quarter always wins at build time.
OPENSTATES = "https://s3.eu-west-2.amazonaws.com/openstates.ng.storage/documents/dataset_"
_QUARTER_NAMES = {1: ("FIRST QUARTER", "QUARTER ONE"), 2: ("SECOND QUARTER", "QUARTER TWO"),
                  3: ("THIRD QUARTER", "QUARTER THREE"), 4: ("FOURTH QUARTER", "QUARTER FOUR")}


def _openstates_candidates(name, have):
    """{dest file name: url} for each quarter since BIR_SINCE that OpenStates holds for this state,
    skipping quarters already on disk (in `have`) and quarters that haven't ended yet."""
    from datetime import date
    from urllib.parse import quote
    today = date.today()
    found = {}
    for year in range(BIR_SINCE, today.year + 1):
        for q, spellings in _QUARTER_NAMES.items():
            if f"openstates_{year}-Q{q}.pdf" in have or (year, q * 3) >= (today.year, today.month):
                continue
            for s in spellings:
                url = OPENSTATES + quote(f"{name} STATE {s} BUDGET IMPLEMENTATION REPORT FOR THE YEAR {year}.pdf")
                try:
                    if requests.head(url, headers=UA, timeout=30).status_code == 200:
                        found[f"openstates_{year}-Q{q}.pdf"] = url
                        break
                except requests.RequestException:
                    pass
    return found


def _fetch_bir_state(row):
    urls = []
    if row["method"] != "none":
        try:
            urls = _bir_candidates(row)
        except requests.RequestException as e:
            print(f"bir {row['state']}: discovery failed: {e}")
            urls = [u for u in row["seed_urls"].split("|") if u]
    targets = {Path(u.split("?")[0]).name: u for u in urls}
    folder = RAW / "bir" / row["state"]
    if row.get("openstates"):
        have = {f.name for f in folder.glob("*.pdf")} if folder.exists() else set()
        targets.update(_openstates_candidates(row["openstates"], have))
    manifest_file = folder / "manifest.json"
    manifest = json.loads(manifest_file.read_text()) if manifest_file.exists() else {}
    for name, u in targets.items():
        dest = folder / name
        try:
            save(u, dest)
        except requests.RequestException as e:
            print(f"bir {row['state']}: download failed {u}: {e}")
            continue
        if dest.exists():
            manifest[dest.name] = u
    folder.mkdir(parents=True, exist_ok=True)
    manifest_file.write_text(json.dumps(manifest, indent=1))
    print(f"bir {row['state']}: {len(manifest)} reports")


def fetch_bir():
    import csv
    from concurrent.futures import ThreadPoolExecutor
    with open(ROOT / "data" / "reference" / "state_budget_sources.csv") as fh:
        rows = list(csv.DictReader(fh))
    # Each state is a different server, so they can be checked side by side.
    with ThreadPoolExecutor(max_workers=12) as pool:
        list(pool.map(_fetch_bir_state, rows))


def fetch_news():
    sys.path.insert(0, str(ROOT / "pipeline"))
    sys.path.insert(0, str(ROOT / "pipeline" / "sources"))
    import news
    idx_file = ROOT / "web" / "public" / "data" / "lga_index.json"
    lga_names = {}
    if idx_file.exists():
        for l in json.loads(idx_file.read_text()):
            lga_names.setdefault(l["state"], []).append((l["id"], l["name"]))
    out = RAW / "news" / "news.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    # Fall back to the committed copy if the CI cache was evicted, so history isn't lost.
    seed = out if out.exists() else ROOT / "web" / "public" / "data" / "news.json"
    existing = json.loads(seed.read_text()) if seed.exists() else []
    items = news.fetch(lga_names, existing=existing)
    out.write_text(json.dumps(items, indent=1))
    print(f"news: {len(items)} items")


if __name__ == "__main__":
    for name, fn in [("oagf", fetch_oagf), ("dmo", fetch_dmo), ("nbs", fetch_nbs), ("bir", fetch_bir)]:
        try:
            fn()
        except requests.RequestException as e:  # one agency being down must not block the rest
            print(f"{name}: fetch failed: {e}")
    if "--no-news" not in sys.argv:
        fetch_news()
