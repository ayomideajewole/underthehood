"""Discover and download new source documents. Safe to run repeatedly (skips files already on disk).

    python pipeline/fetch.py            # official documents + news
    python pipeline/fetch.py --no-news

Discovery uses each agency's own machine-readable listing:
  OAGF  - WordPress media API (every FAAC disbursement PDF ever uploaded)
  DMO   - RSS feeds for sub-national and total public debt
  NBS   - microdata catalog 170 (IGR workbook, replaced when a newer year appears)
"""
import json
import re
import sys
import zipfile
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
UA = {"User-Agent": "Mozilla/5.0 (compatible; UnderTheHood/0.1; civic fiscal transparency)"}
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
    for name, fn in [("oagf", fetch_oagf), ("dmo", fetch_dmo), ("nbs", fetch_nbs)]:
        try:
            fn()
        except requests.RequestException as e:  # one agency being down must not block the rest
            print(f"{name}: fetch failed: {e}")
    if "--no-news" not in sys.argv:
        fetch_news()
