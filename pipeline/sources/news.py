"""News signal: Nigerian outlet RSS feeds + Google News searches per state.

Each item is tagged with the states / LGAs it mentions and the fiscal topics it covers
(allocation, debt, budget, projects, IGR, accountability, local government). Only items
that name a place AND a fiscal topic are kept; that is the "what was done with the money"
feed on each state page. Optional LLM extraction of project records lives in extract.py.
"""
import hashlib
import json
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote_plus

import feedparser
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import STATES  # noqa: E402

UA = {"User-Agent": "UnderTheHood/0.1 (+https://github.com/; civic fiscal transparency)"}

OUTLETS = {
    "Premium Times": "https://www.premiumtimesng.com/feed",
    "Punch": "https://punchng.com/feed/",
    "Vanguard": "https://www.vanguardngr.com/feed/",
    "Nairametrics": "https://nairametrics.com/feed/",
    "BusinessDay": "https://businessday.ng/feed/",
    "ICIR": "https://www.icirnigeria.org/feed/",
    "Daily Trust": "https://dailytrust.com/feed/",
    "Channels TV": "https://www.channelstv.com/feed/",
    "ThisDay": "https://www.thisdaylive.com/index.php/feed/",
    "Leadership": "https://leadership.ng/feed/",
    "Tribune": "https://tribuneonlineng.com/feed/",
    "Peoples Gazette": "https://gazettengr.com/feed/",
    "BudgIT": "https://budgit.org/feed/",
}

GNEWS = "https://news.google.com/rss/search?q={q}&hl=en-NG&gl=NG&ceid=NG:en"
_FISCAL_Q = "(budget OR contract OR project OR loan OR allocation OR FAAC OR IGR OR commissioned)"

TOPICS = {
    "allocation": r"\bFAAC\b|federation account|allocation|statutory revenue|derivation",
    "debt": r"\bloan\b|\bdebt\b|borrow|\bbond\b|facility from|Eurobond",
    "budget": r"\bbudget\b|appropriation|supplementary|MTEF",
    "projects": r"commission(ed|s|ing)?\b|flag(ged)?[- ]off|contract|construction|rehabilitat|project",
    "igr": r"\bIGR\b|internally generated|\btax(es)?\b|\blev(y|ies)\b|revenue service",
    "accountability": r"\bEFCC\b|\bICPC\b|audit|embezzl|fraud|misappropriat|SERAP|diver(t|sion) of funds|probe",
    "local_government": r"local government|council chairm|\bLGAs?\b|\bLGCs?\b|autonomy|ALGON",
}
_TOPIC_RE = {k: re.compile(v, re.I) for k, v in TOPICS.items()}

# Capitals help catch stories that never print the state name.
CAPITALS = {
    "abia": "Umuahia", "adamawa": "Yola", "akwa-ibom": "Uyo", "anambra": "Awka", "bauchi": "Bauchi",
    "bayelsa": "Yenagoa", "benue": "Makurdi", "borno": "Maiduguri", "cross-river": "Calabar",
    "delta": "Asaba", "ebonyi": "Abakaliki", "edo": "Benin City", "ekiti": "Ado[- ]Ekiti",
    "enugu": "Enugu", "gombe": "Gombe", "imo": "Owerri", "jigawa": "Dutse", "kaduna": "Kaduna",
    "kano": "Kano", "katsina": "Katsina", "kebbi": "Birnin[- ]Kebbi", "kogi": "Lokoja",
    "kwara": "Ilorin", "lagos": "Ikeja", "nasarawa": "Lafia", "niger": "Minna", "ogun": "Abeokuta",
    "ondo": "Akure", "osun": "Osogbo", "oyo": "Ibadan", "plateau": "Jos", "rivers": "Port Harcourt",
    "sokoto": "Sokoto", "taraba": "Jalingo", "yobe": "Damaturu", "zamfara": "Gusau", "fct": "Abuja",
}


def _state_patterns():
    pats = {}
    for sid, name, _, _ in STATES:
        names = [re.escape(name), CAPITALS[sid]]
        if sid == "fct":  # "Abuja" alone is usually national-government news.
            names = [r"Federal Capital Territory", r"FCTA?", r"Abuja Municipal", r"Gwagwalada", r"Bwari", r"Kuje", r"Kwali", r"Abaji"]
        if sid == "niger":  # "Niger" alone usually means the country or the Niger Delta.
            names = [r"Niger State", CAPITALS[sid]]
        if sid == "nasarawa":
            names.append("Nassarawa State")
        pats[sid] = re.compile(r"\b(?:" + "|".join(names) + r")\b(?!\s+Delta)", re.I if sid != "fct" else 0)
    return pats


_STATE_RE = _state_patterns()
STATE_NAMES = {sid: name for sid, name, _, _ in STATES}


def tag(text, lga_names, topic_text=None):
    """States/LGAs are found anywhere in the text; topics only in topic_text (the headline)
    so a crime story with a stray 'project' in its summary isn't filed as fiscal news."""
    states = [sid for sid, rx in _STATE_RE.items() if rx.search(text)]
    topics = [k for k, rx in _TOPIC_RE.items() if rx.search(topic_text if topic_text is not None else text)]
    lgas = []
    for sid in states:
        state_words = {STATE_NAMES[sid].lower(), re.sub(r"\[.*?\]", " ", CAPITALS[sid]).lower()}
        for lid, name in lga_names.get(sid, []):
            if len(name) > 3 and name.lower() not in state_words | {"central", "north", "south", "east", "west"} \
                    and re.search(r"\b" + re.escape(name) + r"\b", text, re.I):
                lgas.append({"state": sid, "id": lid})
    return states, lgas, topics


def _clean_html(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s or "")).strip()


def fetch(lga_names, days=120, existing=None, gnews=True, pause=0.4):
    items = {i["id"]: i for i in (existing or [])}
    feeds = [(name, url, None) for name, url in OUTLETS.items()]
    if gnews:
        for sid, name, _, _ in STATES:
            place = f'"{name} State"' if sid != "fct" else '"FCT" Abuja'
            feeds.append(("Google News", GNEWS.format(q=quote_plus(f"{place} {_FISCAL_Q} when:30d")), sid))
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    for source, url, hint in feeds:
        try:
            r = requests.get(url, headers=UA, timeout=25)
            parsed = feedparser.parse(r.content)
        except requests.RequestException as e:
            print("news: feed failed", source, e)
            continue
        for e in parsed.entries:
            title = _clean_html(e.get("title"))
            summary = _clean_html(e.get("summary"))[:600]
            when = e.get("published_parsed") or e.get("updated_parsed")
            dt = datetime(*when[:6], tzinfo=timezone.utc) if when else datetime.now(timezone.utc)
            if dt < cutoff:
                continue
            outlet = source
            if source == "Google News" and " - " in title:
                title, outlet = title.rsplit(" - ", 1)
            # Google News queries are already fiscal; general outlet feeds must say so in the headline.
            states, lgas, topics = tag(f"{title}. {summary}", lga_names, None if source == "Google News" else title)
            if hint and hint not in states:
                states.append(hint)
            if not states or not topics:
                continue
            iid = hashlib.sha1(re.sub(r"\W+", "", title.lower()).encode()).hexdigest()[:16]
            if iid in items:
                items[iid]["states"] = sorted(set(items[iid]["states"]) | set(states))
                continue
            items[iid] = {"id": iid, "title": title, "summary": summary if source != "Google News" else "",
                          "url": e.get("link"), "outlet": outlet, "published": dt.isoformat(timespec="minutes"),
                          "states": sorted(states), "lgas": lgas, "topics": topics}
        time.sleep(pause)
    keep = [i for i in items.values() if i["published"] >= cutoff.isoformat()]
    return sorted(keep, key=lambda i: i["published"], reverse=True)


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    idx = json.loads((root / "web/public/data/lga_index.json").read_text())
    lga_names = {}
    for l in idx:
        lga_names.setdefault(l["state"], []).append((l["id"], l["name"]))
    out = root / "data/raw/news/news.json"
    existing = json.loads(out.read_text()) if out.exists() else []
    items = fetch(lga_names, existing=existing)
    out.write_text(json.dumps(items, indent=1))
    print(f"news: {len(items)} items, states covered: {len({s for i in items for s in i['states']})}")
