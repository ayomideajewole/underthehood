"""Shared helpers: canonical state list, number parsing, name normalisation."""
import re

# Canonical 36 states + FCT with official LGA/Area Council counts (total 774).
STATES = [
    ("abia", "Abia", 17, "South East"), ("adamawa", "Adamawa", 21, "North East"),
    ("akwa-ibom", "Akwa Ibom", 31, "South South"), ("anambra", "Anambra", 21, "South East"),
    ("bauchi", "Bauchi", 20, "North East"), ("bayelsa", "Bayelsa", 8, "South South"),
    ("benue", "Benue", 23, "North Central"), ("borno", "Borno", 27, "North East"),
    ("cross-river", "Cross River", 18, "South South"), ("delta", "Delta", 25, "South South"),
    ("ebonyi", "Ebonyi", 13, "South East"), ("edo", "Edo", 18, "South South"),
    ("ekiti", "Ekiti", 16, "South West"), ("enugu", "Enugu", 17, "South East"),
    ("gombe", "Gombe", 11, "North East"), ("imo", "Imo", 27, "South East"),
    ("jigawa", "Jigawa", 27, "North West"), ("kaduna", "Kaduna", 23, "North West"),
    ("kano", "Kano", 44, "North West"), ("katsina", "Katsina", 34, "North West"),
    ("kebbi", "Kebbi", 21, "North West"), ("kogi", "Kogi", 21, "North Central"),
    ("kwara", "Kwara", 16, "North Central"), ("lagos", "Lagos", 20, "South West"),
    ("nasarawa", "Nasarawa", 13, "North Central"), ("niger", "Niger", 25, "North Central"),
    ("ogun", "Ogun", 20, "South West"), ("ondo", "Ondo", 18, "South West"),
    ("osun", "Osun", 30, "South West"), ("oyo", "Oyo", 33, "South West"),
    ("plateau", "Plateau", 17, "North Central"), ("rivers", "Rivers", 23, "South South"),
    ("sokoto", "Sokoto", 23, "North West"), ("taraba", "Taraba", 16, "North East"),
    ("yobe", "Yobe", 17, "North East"), ("zamfara", "Zamfara", 14, "North West"),
    ("fct", "FCT", 6, "North Central"),
]
assert sum(s[2] for s in STATES) == 774

_ALIASES = {
    "CROSS-RIVER": "cross-river", "CROSSRIVER": "cross-river", "NASSARAWA": "nasarawa",
    "NASSARAW A": "nasarawa", "FCT-ABUJA": "fct", "FCT ABUJA": "fct", "FCT": "fct",
    "FEDERAL CAPITAL TERRITORY": "fct", "ABUJA FEDERAL CAPITAL TERRITORY": "fct", "AKWAIBOM": "akwa-ibom",
}


def state_id(raw):
    """Map any spelling seen in source documents to a canonical state id, else None."""
    if raw is None:
        return None
    s = re.sub(r"\s+", " ", raw.replace("\n", " ")).strip().upper()
    s = re.sub(r"^\d+\s*", "", s)
    s = re.sub(r"\s*(STATE|LGCS)$", "", s).rstrip("*").strip()
    if s in _ALIASES:
        return _ALIASES[s]
    if s.replace(" ", "") in _ALIASES:
        return _ALIASES[s.replace(" ", "")]
    for sid, name, _, _ in STATES:
        if s == name.upper():
            return sid
    return None


_MONEY = re.compile(r"^\(?-?[\d,]+\.\d{1,2}\)?$")


def parse_money(cell):
    """Parse a naira/dollar cell ('1 ,074,203.97', '(70,716.15)', '-') -> float, or None if not money."""
    if cell is None:
        return None
    s = cell.replace("\n", "").replace(" ", "").replace("₦", "")
    if s in ("-", "–", "0", "0.00"):
        return 0.0
    if not _MONEY.match(s):
        return None
    neg = s.startswith("(") or s.startswith("-")
    v = float(s.strip("()").replace(",", "").lstrip("-"))
    return -v if neg else v


def clean_name(raw):
    return re.sub(r"\s+", " ", (raw or "").replace("\n", " ")).strip()


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
