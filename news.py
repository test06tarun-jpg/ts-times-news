"""T.S Times daily pipeline: collect -> group -> check sources -> rank -> write stories.json.
Standard library only, so it runs anywhere without installing anything."""
import json, re, sys, html, hashlib, time, urllib.request, urllib.parse
import ai
import story_types as ST
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import xml.etree.ElementTree as ET

CFG = json.load(open("config.json"))
FEEDS = json.load(open("feeds.json"))
UA = {"User-Agent": "Mozilla/5.0 (compatible; TSTimesBot/0.1)"}
STOP = set("a an the of in on at to for and or as is are was were be by with from after over into this that its it his her their new says say said us vs amid".split())
# Stories matching this are flagged so the app can hide them from readers under 18.
SENSITIVE = re.compile(r"\b(murder|rape|suicide|killed|killing|shot dead|terror\w*|attack|bomb|sex\w*|scandal|assault|harass\w*|gambl\w*|betting|casino|drugs?|porn\w*|abuse|crime|arrested)\b", re.I)
KICKER = {"stocks":"Stocks · Markets","ipos":"IPOs","economy":"Economy","finance":"Personal Finance","startups":"Startups","gold":"Gold","cricket":"Cricket","football":"Football","nba":"NBA","tennis":"Tennis","f1":"Formula 1","hockey":"Hockey","badminton":"Badminton","olympics":"Olympics","kabaddi":"Kabaddi","movies":"Movies","ott":"OTT & Series","music":"Music","tv":"Television","gaming":"Gaming","ai":"AI","gadgets":"Gadgets & Apps","cyber":"Cybersecurity","space":"Space","fashion":"Fashion","food":"Food","travel":"Travel","fitness":"Fitness","exams":"Exams","careers":"Careers","science":"Science","climate":"Climate","policy":"Policy","elections":"Elections","world":"World Affairs","courts":"Courts & Law"}

# A story must mention its topic to be filed there (stops search results drifting, e.g. cricket under kabaddi).
RELEVANT = {
 "kabaddi": r"kabaddi|pkl", "hockey": r"hockey", "badminton": r"badminton|bwf|shuttler|srikanth|lakshya|sindhu|satwik",
 "tennis": r"tennis|wta|atp|grand slam|wimbledon|sinner|alcaraz|sabalenka|djokovic", "f1": r"formula ?(1|one)|\bf1\b|grand prix|verstappen|hamilton|norris",
 "nba": r"\bnba\b|basketball", "football": r"football|soccer|premier league|la liga|champions league|\bfifa\b|uefa|\bisl\b|goal",
 "cricket": r"cricket|\bodi\b|t20|test match|\bipl\b|bcci|wicket|innings|asia cup", "olympics": r"olympic|asian games|athletics|\bioa\b|\bioc\b",
 "elections": r"election|poll|vote|ballot|campaign|assembly|lok sabha|parliament", "gold": r"gold|silver|bullion",
 "ipos": r"\bipo\b|listing|subscription|grey market|\bgmp\b", "space": r"space|isro|nasa|rocket|satellite|moon|mars|astronaut|launch",
 "gaming": r"gaming|esports|playstation|xbox|nintendo|\bgames?\b|steam", "music": r"music|album|concert|singer|song|band|tour",
 "tv": r"\btv\b|television|reality show|serial|bigg boss", "ott": r"netflix|prime video|hotstar|jiocinema|zee5|series|ott|streaming|sonyliv",
 "movies": r"film|movie|box office|bollywood|tollywood|cinema|trailer|actor|actress", "cyber": r"cyber|hack|breach|ransomware|phishing|malware|privacy|data leak",
 "startups": r"startup|funding|raises|unicorn|founder|series [a-d]|seed round", "economy": r"economy|gdp|inflation|trade|export|import|rbi|fiscal|rupee|growth",
}
# Low-value or risky items we never want as news cards.
JUNK = re.compile(r"live stream\w*|where to watch|predict\w*|schedule of play|date, time,? (and )?venue|commentary|live blog|pitch report|playing ?(11|xi)|dream ?11|fantasy|h2h|live score|betting|odds|telecast|how to watch|promo code|coupon", re.I)
# Topic-specific junk: recruitment notices are not news for "careers"; tips and price-ticker spam are not news anywhere.
JUNK_TOPIC = {"careers": re.compile(r"recruitment|vacanc\w*|apply (online|offline)|job alert|walk-?in|sarkari|notification out|admit card", re.I)}
TIPS = re.compile(r"stocks? to buy|targets?,? stop[- ]?loss|buy or sell|top \d+ stocks|stocks? to watch today|multibagger|hot stocks?", re.I)
# "Gold rate today in <city>" style posts: we keep at most one per commodity.
SERIES = re.compile(r"\b(gold|silver|petrol|diesel)\b.*\b(rate|rates|price|prices)\b|\b(rate|rates|price|prices)\b.*\b(today|live)\b", re.I)
SERIES_KEY = re.compile(r"\b(gold|silver|petrol|diesel)\b", re.I)
GENERIC_CAPS = set("india indian indians government minister ministry bank court state states world global company market markets stock stocks share shares price prices today news report reports team match series first second third final city delhi mumbai chennai kolkata bengaluru hyderabad pune monday tuesday wednesday thursday friday saturday sunday january february march april august september october november december today's record breaks".split())
def caps(title):
    """Capitalised words that are not at the start: names of people, teams, firms."""
    w = re.findall(r"[A-Za-z0-9₹.,%]+", title)
    return {x.lower().strip(".,") for x in w if x[:1].isupper() and len(x.strip(".,")) >= 6 and x.lower().strip(".,") not in GENERIC_CAPS}
def numbers(title):
    return {x for x in re.findall(r"\d[\d,.]*\d|\d", title.lower()) if len(x.replace(",", "")) >= 3}
def is_english(t):
    letters = [c for c in t if c.isalpha()]
    return not letters or sum(ord(c) > 0x24F or 0xC0 <= ord(c) <= 0x24F for c in letters) / len(letters) < 0.06
def keep(i):
    text = i["title"] + " " + i["desc"]
    if JUNK.search(i["title"]) or TIPS.search(i["title"]) or not is_english(i["title"]): return False
    jt = JUNK_TOPIC.get(i["topic"])
    if jt and jt.search(i["title"]): return False
    r = RELEVANT.get(i["topic"])
    return not r or re.search(r, text, re.I) is not None

def fetch(url, timeout=15):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()

def clean(t):
    t = html.unescape(re.sub(r"<[^>]+>", " ", t or ""))
    return re.sub(r"\s+", " ", t).strip()

def parse_date(s):
    if not s: return None
    try:
        d = parsedate_to_datetime(s)
    except Exception:
        try: d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except Exception: return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)

def parse_feed(xml_bytes, default_outlet):
    """Reads RSS and Atom. Returns a list of dicts."""
    root = ET.fromstring(xml_bytes)
    out = []
    ns = "{http://www.w3.org/2005/Atom}"
    for it in list(root.iter("item")) + list(root.iter(ns + "entry")):
        def g(tag): 
            e = it.find(tag); return (e.text or "") if e is not None else ""
        title = clean(g("title") or g(ns + "title"))
        link = g("link")
        if not link:
            le = it.find(ns + "link"); link = le.get("href") if le is not None else ""
        desc = clean(g("description") or g(ns + "summary"))
        when = parse_date(g("pubDate") or g(ns + "published") or g(ns + "updated"))
        outlet = default_outlet
        src = it.find("source")
        if src is not None and (src.text or "").strip(): outlet = src.text.strip()
        # Google News titles end with " - Outlet": split it off.
        m = re.match(r"^(.*)\s+-\s+([^-]{2,40})$", title)
        if m and src is not None: title = m.group(1).strip()
        if title and link and when:
            out.append({"title": title, "link": link.strip(), "desc": desc, "when": when, "outlet": outlet})
    return out

def outlet_key(name):
    """Same publisher under different names (BBC / BBC News / BBC Sport) counts once."""
    k = re.sub(r"[^a-z0-9 ]", "", name.lower())
    k = re.sub(r"\b(news|sport|sports|india|the|online|live)\b", "", k)
    return re.sub(r"\s+", " ", k).strip() or name.lower()

def tokens(title):
    w = re.findall(r"[a-z0-9₹%.]+", title.lower())
    return {x.strip(".") for x in w if x.strip(".") and x not in STOP}

def similar(a, b, th):
    if not a or not b: return False
    inter = len(a & b)
    return inter / min(len(a), len(b)) >= th + 0.1 and inter / len(a | b) >= th - 0.15
def same_event(t1, t2):
    """Different wording, same event: a shared name plus a shared figure (e.g. 'Sooryavanshi' and '204')."""
    return bool(caps(t1) & caps(t2)) and bool(numbers(t1) & numbers(t2))

def collect(fetcher=fetch):
    items, errors = [], []
    jobs = []
    for f in FEEDS["feeds"]:
        for t in f["topics"]: jobs.append((f["url"], f["outlet"], t))
    for t, q in FEEDS["searches"].items():
        url = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:2d", "hl": "en-IN", "gl": "IN", "ceid": "IN:en"})
        jobs.append((url, "Google News", t))
    cache = {}
    for url, outlet, topic in jobs:
        try:
            if url not in cache: cache[url] = parse_feed(fetcher(url), outlet)
            for x in cache[url]: items.append({**x, "topic": topic})
        except Exception as e:
            errors.append(f"{outlet} ({topic}): {type(e).__name__}")
    return items, errors

def build(items, now):
    cutoff = now - timedelta(hours=CFG["max_age_hours"])
    items = [i for i in items if keep(i) and i["when"] >= cutoff and i["when"] <= now + timedelta(hours=1)]
    stories = []
    for topic in sorted({i["topic"] for i in items}):
        pool = sorted([i for i in items if i["topic"] == topic], key=lambda i: i["when"], reverse=True)
        groups = []
        for it in pool:
            tk = tokens(it["title"]); it["tk"] = tk
            for g in groups:
                if similar(tk, g["tk"], CFG["similarity"]) or same_event(it["title"], g["items"][0]["title"]): g["items"].append(it); break
            else: groups.append({"tk": tk, "items": [it]})
        for g in groups:
            its = g["items"]; lead = its[0]
            outlets = []
            for i in its:
                if outlet_key(i["outlet"]) not in [outlet_key(o["outlet"]) for o in outlets]: outlets.append({"outlet": i["outlet"], "url": i["link"]})
            n = len(outlets)
            age_h = (now - lead["when"]).total_seconds() / 3600
            score = n * 2 + max(0, 1 - age_h / CFG["max_age_hours"]) * 3
            snippet = next((i["desc"] for i in its if i["desc"] and not i["desc"].lower().startswith(i["title"].lower()[:30])), "")
            deck = snippet[:CFG.get("deck_chars", 420)].rsplit(" ", 1)[0] + "…" if len(snippet) > CFG.get("deck_chars", 420) else snippet
            if len(snippet) > CFG["snippet_chars"]: snippet = snippet[:CFG["snippet_chars"]].rsplit(" ", 1)[0] + "…"
            ist = lead["when"] + timedelta(minutes=CFG["timezone_offset_minutes"])
            stories.append({
                "id": hashlib.md5((topic + lead["title"]).encode()).hexdigest()[:10],
                "topic": topic, "kicker": KICKER.get(topic, topic.title()),
                "headline": lead["title"], "sub": "", "card": snippet or "Read the full report at the source.",
                "full": [], "why": "", "deck": deck, "type": "", "details": {},
                "source": ", ".join(o["outlet"] for o in outlets[:4]) + " (" + ist.strftime("%-d %b, %-I:%M %p") + " IST)",
                "label": "multi" if n >= 2 else "single",
                "sources": outlets[:4], "published": lead["when"].isoformat(),
                "sensitive": bool(SENSITIVE.search(lead["title"] + " " + snippet)), "score": round(score, 2)})
    # keep one "price today" post per commodity across all topics
    seen, kept = set(), []
    for s in sorted(stories, key=lambda s: -s["score"]):
        if SERIES.search(s["headline"]):
            m = SERIES_KEY.search(s["headline"]); k = m.group(1).lower() if m else s["headline"][:20]
            k = "gold" if k == "silver" else k
            if k in seen: continue
            seen.add(k)
        kept.append(s)
    final = []
    for topic in sorted({s["topic"] for s in kept}):
        top = sorted([s for s in kept if s["topic"] == topic], key=lambda s: -s["score"])[:CFG["max_per_topic"]]
        final += top
    return final

# ---- article descriptions (free): read each article's own short description ----
BAD_DESC = re.compile(r"cookie|subscribe|sign in|log in|javascript|latest news|get the latest|breaking news, latest|read more|click here|download the app|all rights reserved", re.I)
def extract_desc(page):
    for pat in (r'<meta[^>]+(?:property|name)=["\'](?:og:description|twitter:description|description)["\'][^>]*?content=["\']([^"\']{40,})["\']',
                r'<meta[^>]+content=["\']([^"\']{40,})["\'][^>]+(?:property|name)=["\'](?:og:description|twitter:description|description)["\']'):
        m = re.search(pat, page, re.I)
        if m: return clean(m.group(1))
    for p in re.findall(r"<p[^>]*>(.*?)</p>", page, re.I | re.S):
        t = clean(p)
        if len(t) >= 80: return t
    return ""
def good_desc(d, title):
    return len(d) >= 60 and is_english(d) and not BAD_DESC.search(d) and not d.lower().startswith(title.lower()[:30])
def gnews_decode(link, fetcher):
    """Google News links hide the real article address. Best effort: ask Google for it; any failure just means no description."""
    m = re.search(r"/articles/([^?/]+)", link)
    if not m: return None
    gid = m.group(1)
    page = fetcher("https://news.google.com/rss/articles/" + gid + "?hl=en-IN&gl=IN&ceid=IN:en", 8).decode("utf-8", "ignore")
    sg = re.search(r'data-n-a-sg="([^"]+)"', page); ts = re.search(r'data-n-a-ts="([^"]+)"', page)
    if not sg or not ts: return None
    inner = json.dumps(["garturlreq", [["X", "X", ["X", "X"], None, None, 1, 1, "US:en", None, 1, None, None, None, None, None, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, None, 0, 0, None, 0], gid, int(ts.group(1)), sg.group(1)])
    body = urllib.parse.urlencode({"f.req": json.dumps([[["Fbv4je", inner, None, "generic"]]])}).encode()
    req = urllib.request.Request("https://news.google.com/_/DotsSplashUi/data/batchexecute", data=body, headers={**UA, "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"})
    with urllib.request.urlopen(req, timeout=8) as r: txt = r.read().decode("utf-8", "ignore")
    return json.loads(json.loads(txt.split("\n\n")[1])[0][2])[1]
def article_desc(story, fetcher=fetch):
    """Try direct links first, then Google News links. Returns a description or ''."""
    urls = sorted(story["sources"], key=lambda o: "news.google.com" in o["url"])
    for o in urls[:2]:
        try:
            url = o["url"]
            if "news.google.com" in url:
                if not CFG.get("resolve_google_links", True): continue
                url = gnews_decode(url, fetcher)
                if not url: continue
            d = extract_desc(fetcher(url, 8)[:300000].decode("utf-8", "ignore"))
            if good_desc(d, story["headline"]): return d
        except Exception:
            continue
    return ""
def enrich(stories, fetcher=fetch, budget_s=None, limit=None):
    """Adds a short description to stories that have none. Free, time-boxed, never fatal. Returns counts for the log."""
    budget_s = budget_s or CFG.get("enrich_budget_seconds", 150); limit = limit or CFG.get("enrich_limit", 90)
    todo = [s for s in sorted(stories, key=lambda s: -s["score"]) if not s["deck"]][:limit]
    t0 = time.time(); done = 0
    def work(s):
        if time.time() - t0 > budget_s: return None
        return article_desc(s, fetcher)
    with ThreadPoolExecutor(max_workers=8) as ex:
        for s, d in zip(todo, ex.map(work, todo)):
            if not d: continue
            s["deck"] = d[:CFG.get("deck_chars", 420)].rsplit(" ", 1)[0] + "…" if len(d) > CFG.get("deck_chars", 420) else d
            if s["card"].startswith("Read the full report"):
                c = d[:CFG["snippet_chars"] + 40]
                s["card"] = c.rsplit(" ", 1)[0] + "…" if len(d) > len(c) else d
            done += 1
    return done, len(todo)

def fetch_markets(fetcher=fetch):
    """Index levels for the paper's markets strip. Free, unofficial source, so every failure is silent and the strip just hides."""
    out, errs = [], []
    for m in CFG.get("markets", []):
        try:
            url = "https://query1.finance.yahoo.com/v8/finance/chart/" + urllib.parse.quote(m["symbol"]) + "?interval=1d&range=5d"
            r = json.loads(fetcher(url, 10))["chart"]["result"][0]
            meta, q = r["meta"], r["indicators"]["quote"][0]["close"]
            closes = [c for c in q if c is not None]
            price = float(meta["regularMarketPrice"]); prev = float(closes[-2] if len(closes) >= 2 else meta["chartPreviousClose"])
            when = datetime.fromtimestamp(meta["regularMarketTime"], timezone.utc).isoformat()
            out.append({"name": m["name"], "price": round(price, 2), "change": round(price - prev, 2), "pct": round((price - prev) / prev * 100, 2), "asof": when})
        except Exception as e:
            errs.append(f"markets {m.get('name')}: {type(e).__name__}")
    return out, errs

def main():
    now = datetime.now(timezone.utc)
    items, errors = collect()
    stories = build(items, now)
    try:
        n, m = enrich(stories); print(f"descriptions added: {n} of {m} tried")
    except Exception as e:
        print("description step skipped:", type(e).__name__)
    for s in stories: s["type"] = ST.classify(s)
    print("typed stories:", sum(1 for s in stories if s["type"]))
    try: print(ai.run(stories, CFG))
    except Exception as e: print("AI step skipped:", type(e).__name__)
    markets, merrs = fetch_markets(); errors += merrs; print(f"markets: {len(markets)} of {len(CFG.get('markets', []))}")
    ist = now + timedelta(minutes=CFG["timezone_offset_minutes"])
    out = {"markets": markets, "generated_at": now.isoformat(), "stamp": "Updated " + ist.strftime("%-I:%M %p") + " IST", "date": ist.strftime("%A, %-d %B %Y"),
           "feed_errors": errors, "stories": stories}
    json.dump(out, open("stories.json", "w"), ensure_ascii=False, indent=1)
    print(f"{len(stories)} stories, {len(errors)} feed errors")
    for e in errors: print(" -", e)
    if not stories: sys.exit("No stories were collected. Not publishing an empty edition."); 

if __name__ == "__main__":
    main()
