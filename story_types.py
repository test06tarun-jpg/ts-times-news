"""Story types for the Movies / OTT head: a rule-based label, and the facts each type may carry.
The label is decided by plain word rules (free, predictable). The facts are filled by the AI step and then checked here:
every fact must be stated in the source text, and numbers that need context (box office, ratings) are dropped when the context is missing."""
import re

TYPE_RULES = [  # first match wins
    ("box_office", re.compile(r"box office|crore (collection|gross|net|mark|club)|opening (day|weekend)|\bgrosses\b|worldwide collection|day \d+ collection|collection day|\bcollections?\b", re.I)),
    ("awards", re.compile(r"\bawards?\b|festival|nominat|oscar|bafta|golden globe|emmy|cannes|iffi|filmfare|national film|grammy|selected for|official selection|\bwinners?\b|\bwins\b", re.I)),
    ("review_reception", re.compile(r"\breviews?\b|critics|critical response|audience reaction|\bratings?\b|imdb|rotten tomatoes", re.I)),
    ("ott_release", re.compile(r"netflix|prime video|amazon prime|jiohotstar|hotstar|zee5|sonyliv|sony liv|apple tv|\baha\b|sun nxt|manorama max|mubi|lionsgate play|jiocinema|\bott\b|streaming|premieres? on|to stream|streams? from", re.I)),
    ("film_development", re.compile(r"begins? (filming|shoot|production)|\bshooting\b|shoot (begins|wraps)|\bwraps\b|first look|teaser|trailer|\bposter\b|announce[sd]?|\bcast(s|ed|ing)?\b|to star|directed by|sequel|biopic|release date", re.I)),
]
LABELS = {"box_office": "Box office", "awards": "Awards", "review_reception": "Reviews", "ott_release": "Streaming", "film_development": "In the works"}
TOPICS = {"movies", "ott"}

# key -> kind ; kinds: str, list, num, enum:<a|b>, cur
SPECS = {
    "film_development": {"production_status": "str", "director": "str", "cast": "list", "production_location": "str", "release_date": "str", "production_house": "str"},
    "box_office": {"collection_value": "num", "currency": "cur", "unit": "str", "collection_basis": "enum:gross|net", "territory": "str", "period": "str", "as_of": "str"},
    "ott_release": {"platform": "str", "premiere_date": "str", "format": "str", "audio_languages": "list", "subtitle_languages": "list", "availability_region": "str"},
    "review_reception": {"reception_summary": "str", "review_count": "num", "rating": "num", "rating_scale": "str", "audience_response": "str"},
    "awards": {"event": "str", "category": "str", "recognition_status": "enum:Official selection|Nominated|Winner", "event_date": "str"},
}
STATUS_EVIDENCE = {"Official selection": r"select", "Nominated": r"nominat", "Winner": r"\bwon\b|\bwins\b|\bwinners?\b|\bwinning\b|\bbags?\b|\bclaims?\b"}

def classify(story):
    if story.get("topic") not in TOPICS: return ""
    text = story["headline"] + " " + (story.get("deck") or "")
    for name, rx in TYPE_RULES:
        if rx.search(text): return name
    return ""

def _norm(t): return re.sub(r"\s+", " ", re.sub(r"[^\w₹$%.,/ -]", " ", str(t).lower())).strip()
def _num_text(v):
    f = float(v); return str(int(f)) if f == int(f) else str(f)

def clean_details(stype, raw, source):
    """Keep only allowed keys whose values are stated in the source text. Returns a (possibly empty) dict."""
    spec = SPECS.get(stype)
    if not spec or not isinstance(raw, dict): return {}
    src = _norm(source); src_nums = source.replace(",", "")
    out = {}
    for key, kind in spec.items():
        v = raw.get(key)
        if v in (None, "", [], {}): continue
        try:
            if kind == "str":
                if _norm(v) in src: out[key] = str(v).strip()
            elif kind == "list":
                items = [str(x).strip() for x in (v if isinstance(v, list) else [v]) if str(x).strip()]
                if items and all(_norm(x) in src for x in items): out[key] = items
            elif kind == "num":
                if re.search(r"(?<![\d.])" + re.escape(_num_text(v)) + r"(?![\d])", src_nums): out[key] = float(v) if float(v) != int(float(v)) else int(float(v))
            elif kind == "cur":
                if v == "INR" and re.search(r"₹|\brs\b|\binr\b|crore|lakh", src): out[key] = v
                elif v == "USD" and re.search(r"\$|\busd\b|million|billion", src): out[key] = v
            elif kind.startswith("enum:"):
                if v not in kind[5:].split("|"): continue
                if key == "collection_basis" and re.search(r"\b" + v + r"\b", src): out[key] = v
                elif key == "recognition_status" and re.search(STATUS_EVIDENCE[v], src): out[key] = v
        except Exception:
            continue
    # context rules: a number without its context is worse than no number
    if stype == "box_office" and not (out.get("collection_value") is not None and out.get("unit") and out.get("collection_basis") and (out.get("territory") or out.get("period"))):
        out = {}
    if stype == "review_reception" and "rating" in out and "rating_scale" not in out: out.pop("rating")
    if stype == "ott_release" and not (out.get("platform") or out.get("premiere_date")): out = {}
    return dict(list(out.items())[:6])
