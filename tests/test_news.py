import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from datetime import datetime, timedelta, timezone
import news
now = datetime(2026, 11, 13, 6, 0, tzinfo=timezone.utc)
def rss(items):
    body = "".join(f"<item><title>{t}</title><link>https://x/{i}</link><description>{d}</description><pubDate>{(now-timedelta(hours=h)).strftime('%a, %d %b %Y %H:%M:%S +0000')}</pubDate>{s}</item>" for i,(t,d,h,s) in enumerate(items))
    return f"<rss><channel>{body}</channel></rss>".encode()
X = rss([("India beat New Zealand by 4 runs in rain-hit 2nd ODI","<p>India won.</p>",3,""),
         ("Rain-hit 2nd ODI: India beat New Zealand by four runs - Mint","",4,"<source>Mint</source>"),
         ("Sensex jumps 1,100 points as markets reopen","Markets rose.",2,""),
         ("Old story from last week","x",200,""),
         ("Man arrested after murder in city","x",1,"")])
items = news.parse_feed(X, "TestOutlet"); assert len(items) == 5
for i in items: i["topic"] = "cricket" if "ODI" in i["title"] else "stocks"
out = news.build(items, now)
cr = [s for s in out if s["topic"] == "cricket"]
assert len(cr) == 1 and cr[0]["label"] == "multi", cr     # two outlets merged
assert not any("last week" in s["headline"] for s in out)   # stale dropped
assert any(s["sensitive"] for s in out)                     # flagged for under-18 filter
assert all(s["label"] in ("multi", "single") for s in out)
assert news.outlet_key("BBC News")==news.outlet_key("BBC Sport")==news.outlet_key("BBC")
assert not news.keep({"title":"PAK vs IND match prediction","desc":"","topic":"cricket"})
assert not news.keep({"title":"Matt Henry leaves ODI squad","desc":"","topic":"kabaddi"})
assert news.keep({"title":"Pro Kabaddi League opener","desc":"","topic":"kabaddi"})
assert not news.keep({"title":"Sabalenka eliminated Laodộng Việt Nam tin tức","desc":"","topic":"tennis"})
assert not news.keep({"title":"Juventus vs Venezia Serie A football prediction","desc":"","topic":"football"})
assert not news.keep({"title":"ATP Finals: Schedule of Play for Sunday","desc":"","topic":"tennis"})
assert news.keep({"title":"Alcaraz to face Zverev in ATP Finals title decider","desc":"","topic":"tennis"})

# --- new: junk, series cap, same-event merge, descriptions ---
assert not news.keep({"title":"DNHDD Recruitment 2026 - Apply Offline for 2 State Mission Manager Posts","desc":"","topic":"careers"})
assert news.keep({"title":"CBSE admit card released for board exams","desc":"","topic":"exams"})
assert not news.keep({"title":"Top 3 stocks to buy: Swiggy, Tata Chemicals | Targets, stop-loss","desc":"","topic":"stocks"})
assert news.same_event("Sooryavanshi, 15, breaks sixes record by scoring 204 off 53 balls","UAE vs India A Cricket Team Standings: Sooryavanshi Hits Record 204")
assert not news.same_event("Sensex jumps 1,100 points as markets reopen","Nifty tops 25,300 as Infosys gains")
G=[("Gold Rate Today in India, 24 Nov 2026 - Live 18K, 22K Gold Prices","",2,""),("Gold Rate Today In Meerut, Check Live 22 And 24 Carat Gold Price","",3,""),("Gold, Silver Rates Today: Check 24K Prices In Delhi, Mumbai","",4,""),("Reliance posts record profit as Sensex rallies","Reliance posted a record quarterly profit on Monday, helped by its oil-to-chemicals business and retail arm.",1,"")]
gi=news.parse_feed(rss(G),"X")
for i in gi: i["topic"]="gold" if "Gold" in i["title"] else "stocks"
go=news.build(gi,now)
assert len([s for s in go if news.SERIES.search(s["headline"])])==1, go
st=[s for s in go if s["topic"]=="stocks"][0]; assert st["deck"].startswith("Reliance posted"), st
# enrichment with a fake fetcher (no network)
PAGE=b'<html><head><meta property="og:description" content="Brent crude fell 7.6% on Monday as hopes of talks between the US and Iran eased supply fears, traders said."></head></html>'
fs={"title":"Oil sinks 7.6%","topic":"world","kicker":"x","headline":"Oil sinks 7.6% on Iran diplomacy","sub":"","card":"Read the full report at the source.","full":[],"why":"","deck":"","source":"x","label":"single","sources":[{"outlet":"A","url":"https://a.example/x"}],"published":"","sensitive":False,"score":3}
n,m=news.enrich([fs],fetcher=lambda u,t=8:PAGE,budget_s=5,limit=5)
assert (n,m)==(1,1) and fs["deck"].startswith("Brent crude") and not fs["card"].startswith("Read the full"), fs
bad={**fs,"deck":"","card":"Read the full report at the source."}
n,m=news.enrich([bad],fetcher=lambda u,t=8:b"<html>Please accept cookies. Sign in to continue reading.</html>",budget_s=5,limit=5)
assert n==0 and bad["deck"]=="" , bad
def boom(u,t=8): raise OSError("blocked")
n,m=news.enrich([{**fs,"deck":""}],fetcher=boom,budget_s=5,limit=5); assert n==0
print("new tests passed")

# --- AI step (fake model, no network) and markets ---
import ai, tempfile, json as _j
SRC="Brent crude fell 7.6% on Monday as hopes of talks between the US and Iran eased supply fears, traders said."
def mk(i,deck): return {"id":i,"headline":"Oil sinks 7.6% on Iran diplomacy","deck":deck,"card":"Read the full report at the source.","why":"","score":5}
assert ai.parse('{"summary":"Brent crude fell 7.6% on hopes of US-Iran talks.","why":"Cheaper oil can ease inflation for Indian households."}',SRC)
assert ai.parse('{"summary":"Brent crude fell 9% on hopes.","why":"x"}',SRC) is None      # invented number rejected
assert ai.parse("SKIP",SRC) is None and ai.parse("not json",SRC) is None
tmp=tempfile.mkdtemp(); calls=[]
def fake(h,t,*a): calls.append(h); return '{"summary":"Brent crude fell 7.6% on hopes of US-Iran talks.","why":"Cheaper oil can ease inflation for Indian households."}'
st=[mk("a",SRC),mk("b","short"),mk("c",SRC)]
rep=ai.run(st,{"ai_max_per_run":1,"ai_monthly_max_calls":10},tmp,fake,now)
assert len(calls)==1 and st[0].get("ai") and not st[1].get("ai"), (rep,st)             # per-run cap and thin text skipped
st2=[mk("a",SRC)]; ai.run(st2,{"ai_max_per_run":5,"ai_monthly_max_calls":10},tmp,fake,now)
assert len(calls)==1 and st2[0].get("ai")                                           # cache: no second call for the same story
st3=[mk("z",SRC)]; ai.run(st3,{"ai_max_per_run":5,"ai_monthly_max_calls":1},tmp,fake,now)
assert len(calls)==1 and not st3[0].get("ai")                                       # monthly cap stops new calls
def boom(h,t,*a): raise OSError("down")
st4=[mk("q",SRC)]; ai.run(st4,{"ai_max_per_run":5,"ai_monthly_max_calls":50},tempfile.mkdtemp(),boom,now); assert not st4[0].get("ai")
YF=_j.dumps({"chart":{"result":[{"meta":{"regularMarketPrice":84000.5,"regularMarketTime":1795000000,"chartPreviousClose":1},"indicators":{"quote":[{"close":[83000.0,None,82800.0,84000.5]}]}}]}}).encode()
mk_,me_=news.fetch_markets(lambda u,t=10:YF)
assert mk_ and mk_[0]["change"]==1200.5 and mk_[0]["pct"]==1.45, mk_
mk2,me2=news.fetch_markets(boom); assert mk2==[] and me2
print("ai + markets tests passed")

# --- Movies / OTT story types and checked facts ---
import story_types as ST
C=lambda h,t="movies":ST.classify({"headline":h,"deck":"","topic":t})
assert C("Ramayana box office day 17: net collection crosses Rs 900 crore")=="box_office"
assert C("Jaya Bachchan film selected for IFFI official selection")=="awards"
assert C("Dhurandhar review: critics praise the lead performance")=="review_reception"
assert C("Mirzapur season 4 premieres on Prime Video next month","ott")=="ott_release"
assert C("Rajinikanth announces new film, shooting begins in Chennai")=="film_development"
assert C("Cricket final tonight","cricket")=="" and C("A quiet note about a film")==""
BO="City of Echoes opened with Rs 18 crore gross in India on its opening day, trade analysts said on 24 November."
ok=ST.clean_details("box_office",{"collection_value":18,"currency":"INR","unit":"crore","collection_basis":"gross","territory":"India","period":"opening day"},BO)
assert ok["collection_value"]==18 and ok["collection_basis"]=="gross" and ok["territory"]=="India", ok
assert ST.clean_details("box_office",{"collection_value":18,"currency":"INR","unit":"crore","collection_basis":"net","territory":"India"},BO)=={}      # basis not in text -> whole number dropped
assert ST.clean_details("box_office",{"collection_value":25,"currency":"INR","unit":"crore","collection_basis":"gross","territory":"India"},BO)=={}      # invented figure
assert ST.clean_details("box_office",{"collection_value":18,"currency":"INR","unit":"crore","collection_basis":"gross"},BO)=={}                            # no territory or period
OT="Signal North, a six-episode series, premieres on Netflix on 4 December with Korean audio and English subtitles."
d=ST.clean_details("ott_release",{"platform":"Netflix","premiere_date":"4 December","audio_languages":["Korean"],"subtitle_languages":["English","Hindi"]},OT)
assert d["platform"]=="Netflix" and d["audio_languages"]==["Korean"] and "subtitle_languages" not in d, d             # Hindi not stated -> list dropped
AW="River of Stars has been selected for the North Coast Film Festival."
assert ST.clean_details("awards",{"event":"North Coast Film Festival","recognition_status":"Official selection"},AW)["recognition_status"]=="Official selection"
assert "recognition_status" not in ST.clean_details("awards",{"event":"North Coast Film Festival","recognition_status":"Winner"},AW)
RV="Glass Orchard gets mostly positive reviews; one critic gave it 4 out of 5."
assert "rating" not in ST.clean_details("review_reception",{"rating":4,"reception_summary":"mostly positive reviews"},RV)   # no scale
# typed AI call end to end with a fake model
import ai
TXT="City of Echoes opened with Rs 18 crore gross in India on its opening day, trade analysts said on 24 November. The film stars Ira Sen."
reply='{"summary":"City of Echoes opened with Rs 18 crore gross in India on day one.","why":"Opening numbers shape how long theatres keep a film.","details":{"collection_value":18,"currency":"INR","unit":"crore","collection_basis":"gross","territory":"India","period":"opening day","as_of":"1 January"}}'
st={"id":"bx","headline":"City of Echoes opens with Rs 18 crore","deck":TXT,"card":"Read the full report at the source.","why":"","score":5,"topic":"movies","type":"box_office"}
ai.run([st],{"ai_max_per_run":5,"ai_monthly_max_calls":50},tempfile.mkdtemp(),lambda h,t,s_: reply,now)
assert st["details"]["territory"]=="India" and "as_of" not in st["details"], st
print("movies/ott type tests passed")
print("all tests passed:", len(out), "stories")
