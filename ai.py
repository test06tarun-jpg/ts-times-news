"""Optional AI step for T.S Times: a short summary and a 'why it matters' line for the strongest stories.
Rules that keep it honest and cheap:
  * Off unless the ANTHROPIC_API_KEY secret is set. Without it the pipeline runs exactly as before.
  * Uses only the headline and the article description we already collected. No description, no AI text.
  * Any number in the AI text must appear in the source text, otherwise the AI text is thrown away.
  * Hard caps per run and per month, plus a cache so a story is never paid for twice.
Standard library only."""
import os, json, re, urllib.request
import story_types as ST
from datetime import datetime, timedelta, timezone

MODEL = "claude-haiku-5-5"
SYSTEM = ("You write for T.S Times, a news product for Indian students and young professionals. "
          "Use ONLY the facts in the headline and text you are given. Never add names, numbers, causes, quotes or predictions that are not in that text. "
          "Never advise anyone to buy or sell anything. If the text says no more than the headline, reply exactly: SKIP. "
          'Otherwise reply with JSON only: {"summary": "at most 2 plain sentences, under 45 words", "why": "one sentence, under 22 words, saying why a young reader should care"}')

def enabled():
    return bool(os.environ.get("ANTHROPIC_API_KEY"))

def system_for(stype):
    if not stype: return SYSTEM
    keys = ", ".join(ST.SPECS[stype])
    return SYSTEM.replace('"why": "one sentence, under 22 words, saying why a young reader should care"}',
        '"why": "one sentence, under 22 words, saying why a young reader should care", "details": {...}}') + (
        f" This is a '{stype}' story. In details, include ONLY these keys: {keys}. Include a key only if the text states it explicitly, and copy the value exactly as written in the text. "
        "Lists are JSON arrays. Numbers are plain numbers. Never guess or convert. Leave out anything not stated.")
def call_api(headline, text, stype="", timeout=30):
    body = json.dumps({"model": MODEL, "max_tokens": 320 if stype else 220, "system": system_for(stype),
                       "messages": [{"role": "user", "content": f"Headline: {headline}\nText: {text}"}]}).encode()
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=body, headers={
        "x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01", "content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        d = json.loads(r.read())
    return "".join(b.get("text", "") for b in d.get("content", []) if b.get("type") == "text").strip()

def _nums(t):
    return {n.replace(",", "").rstrip(".") for n in re.findall(r"\d[\d,]*\.?\d*", t)}

def parse(reply, source_text, stype=""):
    """Returns (summary, why, details) or None. Rejects anything that is not clean JSON or that invents a number."""
    if not reply or reply.strip().upper().startswith("SKIP"): return None
    m = re.search(r"\{.*\}", reply, re.S)
    if not m: return None
    try: j = json.loads(m.group(0))
    except Exception: return None
    s, w = str(j.get("summary", "")).strip(), str(j.get("why", "")).strip()
    if not s or len(s) > 400 or len(w) > 240: return None
    if (_nums(s) | _nums(w)) - _nums(source_text): return None
    return s, w, ST.clean_details(stype, j.get("details"), source_text) if stype else {}

def run(stories, cfg, base_dir=".", caller=call_api, now=None):
    """Adds summary + why to the best stories. Returns a one-line report for the log."""
    if not enabled() and caller is call_api: return "AI step off (no key set)"
    now = now or datetime.now(timezone.utc)
    cpath, upath = os.path.join(base_dir, "ai_cache.json"), os.path.join(base_dir, "ai_usage.json")
    def load(p, d):
        try: return json.load(open(p))
        except Exception: return d
    cache, usage = load(cpath, {}), load(upath, {})
    month = now.strftime("%Y-%m")
    if usage.get("month") != month: usage = {"month": month, "calls": 0}
    cap_run, cap_month = cfg.get("ai_max_per_run", 40), cfg.get("ai_monthly_max_calls", 3000)
    used = skipped = hits = 0
    for s in sorted(stories, key=lambda s: -s["score"]):
        src = s.get("deck_src") or s.get("deck") or ""
        if len(src) < 60: continue
        stype = s.get("type", "")
        ck = s["id"] + ("|" + stype if stype else "")
        c = cache.get(ck)
        if c is None:
            if used >= cap_run or usage["calls"] >= cap_month: continue
            try:
                reply = caller(s["headline"], src, stype) if stype else caller(s["headline"], src)
                out = parse(reply, s["headline"] + " " + src, stype)
            except Exception:
                out = None
            used += 1; usage["calls"] += 1
            c = {"ok": bool(out), "summary": out[0] if out else "", "why": out[1] if out else "", "details": out[2] if out else {}, "ts": now.isoformat()}
            cache[ck] = c
            if not out: skipped += 1
        if c["ok"]:
            s["deck_src"] = src; s["deck"] = c["summary"]; s["why"] = c["why"]; s["ai"] = True
            s["card"] = c["summary"]
            if c.get("details"): s["details"] = c["details"]
            hits += 1
    keep = (now - timedelta(days=7)).isoformat()
    cache = {k: v for k, v in cache.items() if v.get("ts", "") >= keep}
    json.dump(cache, open(cpath, "w"), ensure_ascii=False)
    json.dump(usage, open(upath, "w"))
    return f"AI step: {used} new calls, {hits} stories with AI text, {skipped} skipped; month total {usage['calls']} of {cap_month}"
