"""Boundaries: GRID3 state & LGA polygons (via geoBoundaries, CC BY 4.0) -> compact web GeoJSON.

ADM2 features carry no state attribute, so each LGA is placed in the state polygon that
contains its representative point, then matched to OAGF council names by fuzzy match.
"""
import difflib
import json
import re
import sys
from pathlib import Path

from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.geometry.polygon import orient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import slug, state_id  # noqa: E402

# OAGF spellings that fuzzy matching alone gets wrong.
# Keys are normalised GRID3 names, values the normalised OAGF name for the same council.
_NAME_FIXES = {
    "onisha north": "onitsha north", "onisha south": "onitsha south",
    "esit eket": "uquo", "nsit atai": "ekpe atai", "birnin magaji kiyaw": "kiyawa",
    "wasagu danko": "danko wasagu", "chanchaga": "minna", "gbonyin": "aiyekire", "oru east": "oru",
    "atakunmosa east": "atakumosa east", "atakunmosa west": "atakumosa west",
    "municipal area council": "abuja municipal",
}


def _d3(geom):
    """d3-geo wants clockwise exterior rings (the reverse of RFC 7946), otherwise it fills
    the whole globe except the shape."""
    if isinstance(geom, Polygon):
        return orient(geom, sign=-1.0)
    if isinstance(geom, MultiPolygon):
        return MultiPolygon([orient(g, sign=-1.0) for g in geom.geoms])
    return geom


def _round(geom, nd=3):
    def r(c):
        if isinstance(c[0], (int, float)):
            return [round(c[0], nd), round(c[1], nd)]
        return [r(x) for x in c]
    g = mapping(_d3(geom))
    return {"type": g["type"], "coordinates": r(g["coordinates"])}


def _norm(s):
    s = re.sub(r"[^a-z ]", "", re.sub(r"\s+", " ", s.lower().replace("-", " ").replace("/", " "))).strip()
    s = re.sub(r"\s+", " ", s)
    return _NAME_FIXES.get(s, s)


def build(raw_dir, out_dir, council_names):
    raw_dir, out_dir = Path(raw_dir), Path(out_dir)
    adm1 = json.loads((raw_dir / "adm1.geojson").read_text())
    adm2 = json.loads((raw_dir / "adm2.geojson").read_text())

    states = []
    for f in adm1["features"]:
        sid = state_id(f["properties"]["shapeName"])
        states.append((sid, shape(f["geometry"])))
    (out_dir / "geo").mkdir(parents=True, exist_ok=True)
    (out_dir / "geo" / "states.json").write_text(json.dumps({
        "type": "FeatureCollection",
        "features": [{"type": "Feature", "id": sid, "properties": {"id": sid},
                      "geometry": _round(g.simplify(0.01, preserve_topology=True))} for sid, g in states],
    }))

    by_state = {}
    for f in adm2["features"]:
        g = shape(f["geometry"])
        pt = g.representative_point()
        sid = next((s for s, sg in states if sg.contains(pt)), None)
        if sid is None:
            sid = min(states, key=lambda s: s[1].distance(pt))[0]
        by_state.setdefault(sid, []).append((f["properties"]["shapeName"], g))

    unmatched = []
    for sid, feats in by_state.items():
        names = council_names.get(sid, [])
        norm_names = {_norm(n): n for n in names}
        used = set()
        out = []
        for gname, g in feats:
            key = _norm(gname)
            match = norm_names.get(key)
            if match is None:
                cand = difflib.get_close_matches(key, [k for k in norm_names if norm_names[k] not in used], n=1, cutoff=0.6)
                match = norm_names[cand[0]] if cand else None
            if match is None:
                unmatched.append((sid, gname))
            else:
                used.add(match)
            out.append({"type": "Feature", "properties": {"name": gname, "id": slug(match) if match else None},
                        "geometry": _round(g.simplify(0.003, preserve_topology=True))})
        (out_dir / "geo" / f"lga-{sid}.json").write_text(json.dumps({"type": "FeatureCollection", "features": out}))
    if unmatched:
        print(f"geo: {len(unmatched)} LGA polygons without a council-name match:", unmatched[:20])
