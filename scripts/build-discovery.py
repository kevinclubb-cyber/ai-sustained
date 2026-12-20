#!/usr/bin/env python3
"""Rebuild everything that helps search engines and readers find the site.

Source of truth: search-index.json (one entry per article and case study).
Run from the repo root after adding or editing an entry:

    python3 -I scripts/build-discovery.py

It is safe to run repeatedly. It writes:
  - articles/index.html        the index of every issue
  - feed.xml                   RSS feed of articles and case studies
  - sitemap.xml                adds <lastmod>, keeps order and priorities
  - llms.txt                   appends any page not yet listed
and, inside every article and case study, between marker comments:
  - a "Read next" link straight after the takeaway (ais-next)
  - a "Keep reading" block of three related pieces, before the footer, with
    the click tracking for all onward links (ais-more)
  - the AI credit: one short line under the headline and standfirst (ais-ai)
    and the full note at the foot (ais-ai-foot), both linking to
    /ai-disclosure/, plus publishingPrinciples in the Article structured data.
    A page whose own text says something different (Issue 017a) carries a
    "credit" in its search-index.json entry, and that wins at both ends
  - labels on AI-made media where a reader meets it (ais-ai-media)
  - on issues that had a subscribe bar above the headline, the bar is moved
    into the closing invitation, so the page opens with the editorial (ais-sub)
Articles and case studies carry no outside-headline ticker (19 Dec 2026).
  - breadcrumb structured data, the feed link and any missing social tags
It also adds the analytics hostname guard (ais-ga-guard) to any page it
touches that loads GA4 without one.
"""
import datetime
import html
import json
import os
import re
import subprocess
import sys
import importlib.util

_spec = importlib.util.spec_from_file_location(
    "add_ticker", os.path.join(os.path.dirname(os.path.abspath(__file__)), "ticker", "add_ticker.py")
)
ticker = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ticker)  # ensure_ticker(): the AI news bar on every article and case study

_spec = importlib.util.spec_from_file_location(
    "relations", os.path.join(os.path.dirname(os.path.abspath(__file__)), "relations.py")
)
relations = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(relations)  # connected pieces: content/relations.json, both directions from one record

_spec = importlib.util.spec_from_file_location("nav", os.path.join(os.path.dirname(os.path.abspath(__file__)), "nav.py"))
nav = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(nav)  # one navigation for every header: scripts/nav.py

HOST = "https://ai-sustained.com"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
TODAY = datetime.date.today().isoformat()
STOP = set(
    "the a an and or of to in is it its for on with that this what why how you your "
    "not no are was be as at by from one who now ai we us our they their than then "
    "can could would have has had will just into out up when if but so do does did".split()
)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def write(path, text):
    if os.path.exists(path) and read(path) == text:
        return False
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    return True


def page_file(url):
    return os.path.join(url.strip("/"), "index.html") if url != "/" else "index.html"


def esc(text):
    return html.escape(html.unescape(text), quote=True)


def nice_date(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.day} {d.strftime('%b %Y')}"


def between(text, name, block, anchor_re, before=True, last=False):
    """Put `block` between <!-- name:start/end --> markers, replacing an old one."""
    start, end = f"<!-- {name}:start -->", f"<!-- {name}:end -->"
    text = re.sub(re.escape(start) + r"[\s\S]*?" + re.escape(end) + r"\n?", "", text)
    if not block:
        return text
    found = list(re.finditer(anchor_re, text))
    if not found:
        raise SystemExit(f"no anchor {anchor_re!r} for {name}")
    m = found[-1] if last else found[0]
    at = m.start() if before else m.end()
    return text[:at] + f"{start}\n{block}\n{end}\n" + text[at:]


# ---------------------------------------------------------------- catalogue
index = json.loads(read("search-index.json"))["pages"]
items = [
    p
    for p in index
    if re.fullmatch(r"/(articles|case-studies)/[^/]+/", p["url"])
    and os.path.exists(page_file(p["url"]))
    and "noindex" not in read(page_file(p["url"]))[:20000]
]
items.sort(key=lambda p: p["date"], reverse=True)
by_url = {p["url"]: p for p in items}
# Connected pieces (content/relations.json). A reviewed record that is broken stops the build here.
rel = relations.Relations(index)
rel.report(sys.stderr)
home, cases = read("index.html"), read("case-studies/index.html")


def cover(p):
    if p.get("card"):   # an issue: its card block in search-index.json is the one source
        return p["card"]["img"], html.unescape(p["card"]["alt"])
    for source in (home, cases):
        m = re.search(
            r'href="' + re.escape(p["url"]) + r'"[^>]*>[\s\S]{0,400}?<img[^>]*\bsrc="([^"]+)"[^>]*\balt="([^"]*)"',
            source,
        )
        if m:
            return m.group(1), html.unescape(m.group(2))
    return None, ""


def words(p):
    text = f"{p['title']} {p.get('tags', '')} {p.get('tags', '')} {p['summary']}".lower()
    return {w for w in re.findall(r"[a-z0-9]{3,}", text) if w not in STOP}


# Site search lists the games by name. The register in assets/daily.js is the
# one place that says which games are live, so the entries must match it: a
# live game without an entry cannot be found, and a switched-off one must not
# be offered. Entries carry the page's public description only, never an
# answer, a draft or a future edition.
_reg = re.findall(r"\{\s*id:\s*'(\w+)'[^}]*?url:\s*'([^']+)'[^}]*?live:\s*(true|false)", read("assets/daily.js"))
_live = {u for _i, u, on in _reg if on == "true"}
_listed = {p["url"] for p in index if p.get("type") == "Game"}
if not _reg:
    raise SystemExit("could not read the games register in assets/daily.js")
if _listed != _live:
    raise SystemExit(
        "search-index.json Game entries do not match the live games in assets/daily.js: "
        f"missing {sorted(_live - _listed)}, not live {sorted(_listed - _live)}"
    )

for p in items:
    p["words"] = words(p)
    p["cover"], p["alt"] = cover(p)
    p["kind"] = "Case study" if p["url"].startswith("/case-studies/") else "Article"


def ranked(p, skip=()):
    def score(q):
        shared = len(p["words"] & q["words"])
        return (shared / (len(p["words"] | q["words"]) or 1), q["date"])

    return sorted((q for q in items if q is not p and q["url"] not in skip), key=score, reverse=True)


def related(p, n=3, skip=()):
    order = ranked(p, skip)
    picks = order[:n]
    # Always offer one piece of the other kind, so articles feed case studies.
    if all(q["kind"] == p["kind"] for q in picks):
        other = next((q for q in order if q["kind"] != p["kind"]), None)
        if other:
            picks[-1] = other
    return picks


def read_next(p, skip=()):
    """The one piece offered straight after the takeaway.

    A `next` URL in the page's search-index.json entry wins. Otherwise the
    best-matching piece of the same kind that the page does not already link
    to in its subscribe slab."""
    chosen = by_url.get(p.get("next", ""))
    if chosen and chosen is not p:
        return chosen
    order = ranked(p, skip)
    return next((q for q in order if q["kind"] == p["kind"]), order[0] if order else None)


def content_id(q):
    """issue028, issue017a, case007: the ids the home page catalogue sends."""
    m = re.match(r"(Issue|Case study)\s+(\w+)", q["ref"])
    return ("issue" if m.group(1) == "Issue" else "case") + m.group(2).lower() if m else q["url"].strip("/")


def content_type(q):
    return "case_study" if q["kind"] == "Case study" else "article"


# ------------------------------------------------------------- issue cards
# One source for every issue: the "card" block of its record in search-index.json.
# The home grid (#editorial-grid), the full archive (/articles/), Read next and
# Keep reading are all written from it, so publishing an issue is one entry.
# Text in a card block is HTML (entities allowed), written out as it stands.
TOPICS = {
    "practical": "Plain English", "models": "New models", "security": "Security and scams",
    "work": "Work and jobs", "rules": "Rules and safety", "society": "Big picture",
}
QUICK_MAX = 7   # minutes: a "quick read" is this long or shorter (the same figure as the home catalogue script)
issues = [p for p in items if p["kind"] == "Article"]
for _p in issues:
    _c = _p.get("card")
    if not _c:
        raise SystemExit(f'{_p["url"]}: no "card" block in search-index.json (see CLAUDE.md, "One entry per issue")')
    _lost = [k for k in ("topic", "label", "kind", "mins", "deck", "img", "alt") if _c.get(k) in (None, "")]
    if _lost or _c["topic"] not in TOPICS or not re.fullmatch(r"Issue \d{3}[a-z]?", _p["ref"]):
        raise SystemExit(f'{_p["url"]}: card block needs {_lost or "a known topic and an Issue NNN ref"}')
    if not os.path.exists(_c["img"].lstrip("/")):
        raise SystemExit(f'{_p["url"]}: card image {_c["img"]} is not in the repository')
if len({p["ref"] for p in issues}) != len(issues):
    raise SystemExit("two issues share an issue number in search-index.json")
if sum(1 for p in issues if p["card"].get("start")) > 1:
    raise SystemExit('more than one issue is marked "start": true')


def issue_id(p):
    return p["ref"].replace("Issue ", "")


def card_title(p):
    return p["card"].get("title") or p["title"]


def inventory(markup, tag):
    """What a built list of issue links holds, read back from the markup: used to prove nothing was lost."""
    out = []
    for attrs in re.findall(r'<a class="' + tag + r'[^"]*"([^>]*)>', markup):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', attrs))
        out.append((a.get("href"), a.get("data-issue"), a.get("data-topic"), a.get("data-mins"),
                    a.get("data-spotlight"), bool(re.search(r"\sdata-start(?=\s|$)", attrs))))
    return out


EXPECTED = [
    (p["url"], issue_id(p), p["card"]["topic"], str(p["card"]["mins"]),
     str(p["card"]["pick"]) if p["card"].get("pick") else None, bool(p["card"].get("start")))
    for p in issues
]
if "/^(" + "|".join(TOPICS) + ")$/" not in home:
    raise SystemExit("index.html: the ais-legacy-filter topic list does not match TOPICS in build-discovery.py")
GRID = re.compile(r'(<section class="grid" id="editorial-grid">\n)([\s\S]*?)(\n  </section>)')
_m = GRID.search(home)
if not _m:
    raise SystemExit("index.html: #editorial-grid not found")
# Home shows six: the three newest issues as illustrated cards, the next three as compact links, and the archive
# count. scripts/home.py writes them (build-news.py calls the same function, so the daily job keeps the six clear
# of whatever leads). The full list, the filter and the jump keys are on /articles/.
_hspec = importlib.util.spec_from_file_location("home", os.path.join(os.path.dirname(os.path.abspath(__file__)), "home.py"))
homemod = importlib.util.module_from_spec(_hspec)
_hspec.loader.exec_module(homemod)
_grid = homemod.grid()
_six = [x[0] for x in inventory(_grid, "card")] + re.findall(r'<li><a href="([^"]+)"', _grid)
if len(_six) != len(set(_six)) or not set(_six) <= {p["url"] for p in issues} or len(_six) > 6:
    raise SystemExit("home editorial links: duplicates, or a link that is not a published issue")
if write("index.html", home[: _m.start(2)] + _grid + home[_m.end(2):]):
    print("   index.html (six editorial links)")
home = read("index.html")

# Read time per piece (articles only).
MINS = {p["url"]: p["card"]["mins"] for p in issues}


def slab_links(text):
    """Catalogue pages a page already links to from its hand-written subscribe slab."""
    found = []
    for slab in re.findall(r'<section\b[^>]*class="cta-slab"[\s\S]*?</section>', text):
        found += [u for u in re.findall(r'href="(/(?:articles|case-studies)/[^"#?]+/)"', slab) if u in by_url]
    return list(dict.fromkeys(found))


def takeaway_end(text):
    """Index just after the element carrying class="takeaway", or None."""
    m = re.search(r'<(\w+)\b[^>]*\bclass="(?:[^"]*\s)?takeaway(?:\s[^"]*)?"', text)
    if not m:
        return None
    depth = 0
    for t in re.finditer(r"<(/?)" + m.group(1) + r"\b[^>]*>", text[m.start():]):
        depth += -1 if t.group(1) else 1
        if depth == 0:
            return m.start() + t.end()
    return None


# Analytics only ever runs on the live site. Google's own opt-out switch for
# this measurement ID, set before Tag Manager or gtag.js load, so previews on
# pages.dev and local servers never reach the live GA4 property.
GA_ID = "G-L3WZNV09BB"
GA_GUARD = (
    "<!-- ais-ga-guard: analytics on the live site only, never on previews or localhost -->\n"
    "<script>if(!/^(www\\.)?ai-sustained\\.com$/.test(location.hostname))window['ga-disable-" + GA_ID + "']=true;</script>\n"
)


def ensure_ga_guard(text):
    if GA_ID not in text or "ais-ga-guard" in text:
        return text
    loaders = [
        i
        for i in (text.find("<script>(function(w,d,s,l,i)"), text.find('<script async src="https://www.googletagmanager.com/gtag/js'))
        if i >= 0
    ]
    if not loaders:
        return text
    at = min(loaders)
    comment = text.rfind("<!-- Google Tag Manager -->", 0, at)
    if comment >= 0 and not text[comment + len("<!-- Google Tag Manager -->"):at].strip():
        at = comment
    consent = text.find("window.AISConsent")
    if 0 <= at < consent:
        raise SystemExit("GA guard would land inside the consent block")
    return text[:at] + GA_GUARD + text[at:]


# ------------------------------------------------- per-page blocks and tags
MORE_CSS = (
    ".ais-more{box-sizing:border-box;width:100%;clear:both;background:#143326;color:#F2ECD9;"
    "border-top:1px solid rgba(242,236,217,.18);padding:44px 24px 40px;text-align:left}"
    ".ais-more *{box-sizing:border-box}"
    ".ais-more-in{max-width:1100px;margin:0 auto}"
    ".ais-more-k{font:600 11px/1.4 'JetBrains Mono',monospace;letter-spacing:.2em;text-transform:uppercase;"
    "color:#E8FF3A;margin:0 0 18px}"
    ".ais-more-g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}"
    ".ais-more-g a{display:flex;flex-direction:column;gap:10px;padding:20px;border:1px solid rgba(242,236,217,.18);"
    "border-radius:6px;background:rgba(242,236,217,.05);color:#F2ECD9;text-decoration:none;"
    "transition:border-color .15s,transform .15s}"
    ".ais-more-g a:hover,.ais-more-g a:focus-visible{border-color:#E8FF3A;transform:translateY(-2px)}"
    ".ais-more-r{font:500 10.5px/1.4 'JetBrains Mono',monospace;letter-spacing:.14em;text-transform:uppercase;"
    "color:rgba(242,236,217,.62)}"
    ".ais-more-t{font:600 20px/1.25 'Fraunces',Georgia,serif;color:#F2ECD9}"
    ".ais-more-s{font:400 14px/1.55 'Inter',system-ui,sans-serif;color:#D8F3DC}"
    ".ais-more-all{margin:22px 0 0;font:500 12px/1.6 'JetBrains Mono',monospace;letter-spacing:.06em}"
    ".ais-more-all a{color:#E8FF3A;text-decoration:none;border-bottom:1px solid transparent;margin-right:22px}"
    ".ais-more-all a:hover,.ais-more-all a:focus-visible{border-bottom-color:#E8FF3A}"
    "@media(max-width:820px){.ais-more-g{grid-template-columns:1fr}.ais-more{padding:36px 18px 32px}"
    ".ais-more-s{display:none}.ais-more-g a{gap:8px;padding:16px 18px}.ais-more-t{font-size:18px}}"
    "@media(prefers-reduced-motion:reduce){.ais-more-g a{transition:none}.ais-more-g a:hover{transform:none}}"
)

# "Read next": one piece, straight after the takeaway. Literal colours, not
# custom properties, because two older pages define none.
NEXT_CSS = (
    ".ais-next{box-sizing:border-box;clear:both;margin:36px 0 30px;text-align:left}"
    ".ais-next *{box-sizing:border-box}"
    ".ais-next a{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:18px;row-gap:8px;align-items:center;"
    "padding:22px 24px;border-radius:8px;background:#143326;border:1px solid rgba(242,236,217,.18);"
    "border-left:4px solid #E8FF3A;color:#F2ECD9;text-decoration:none;transition:border-color .15s,transform .15s}"
    ".ais-next a:hover,.ais-next a:focus-visible{border-color:#E8FF3A;transform:translateY(-2px)}"
    ".ais-next a:focus-visible{outline:2px solid #E8FF3A;outline-offset:3px}"
    ".ais-next-k{grid-column:1;font:600 11px/1.4 'JetBrains Mono',monospace;letter-spacing:.18em;text-transform:uppercase;color:#E8FF3A}"
    ".ais-next-t{grid-column:1;font:600 22px/1.25 'Fraunces',Georgia,serif;color:#F2ECD9}"
    ".ais-next-s{grid-column:1;font:400 14px/1.55 'Inter',system-ui,sans-serif;color:#D8F3DC}"
    ".ais-next-go{grid-column:2;grid-row:1/span 3;font:600 28px/1 'Space Grotesk',system-ui,sans-serif;color:#E8FF3A;"
    "transition:transform .15s}"
    ".ais-next a:hover .ais-next-go,.ais-next a:focus-visible .ais-next-go{transform:translateX(4px)}"
    "@media(max-width:640px){.ais-next{margin:28px 0 24px}.ais-next a{padding:18px 18px 18px 16px;column-gap:12px}"
    ".ais-next-t{font-size:19px}.ais-next-go{font-size:22px}}"
    "@media(prefers-reduced-motion:reduce){.ais-next a,.ais-next-go{transition:none}"
    ".ais-next a:hover,.ais-next a:focus-visible,.ais-next a:hover .ais-next-go{transform:none}}"
)


def track_attrs(q, source, position):
    return (
        f' data-ais-src="{source}" data-ais-id="{content_id(q)}" data-ais-type="{content_type(q)}"'
        f' data-ais-pos="{position}"'
    )


def next_block(q):
    meta = [esc(q["ref"])]
    if q["url"] in MINS:
        meta.append(f'{MINS[q["url"]]} min read')
    return (
        f'<aside class="ais-next" aria-label="Read next">\n<style>{NEXT_CSS}</style>\n'
        f'  <a href="{q["url"]}"{track_attrs(q, "next_key", 1)}>'
        f'<span class="ais-next-k">Read next &middot; {" &middot; ".join(meta)}</span>'
        f'<span class="ais-next-t">{esc(q["title"])}</span>'
        f'<span class="ais-next-s">{esc(q["summary"])}</span>'
        f'<span class="ais-next-go" aria-hidden="true">&rarr;</span></a>\n</aside>'
    )


# One delegated click listener per page, written inside the Keep reading
# block. It reports onward clicks as the home page's select_content event:
# the generated links carry data-ais-*; the hand-written subscribe-slab links
# and the "All articles" back link are matched by selector. Never holds up a
# click, and does nothing if gtag is missing.
TRACK_JS = (
    "(function(){var M=__MAP__;"
    "document.addEventListener('click',function(e){"
    "if(typeof gtag!=='function'||!e.target||!e.target.closest)return;"
    "var a=e.target.closest('a[data-ais-src],.cta-slab a[href],a.backnav');if(!a)return;"
    "var s=a.getAttribute('data-ais-src'),id=a.getAttribute('data-ais-id'),ty=a.getAttribute('data-ais-type'),"
    "h=a.getAttribute('href');"
    "if(!s){if(/\\bbacknav\\b/.test(a.className)){s='backnav';id='articles';ty='index';}"
    "else if(M[h]){s='slab_related';id=M[h][0];ty=M[h][1];}else return;}"
    "try{gtag('event','select_content',{content_type:ty,content_id:id,source:s,"
    "position:+(a.getAttribute('data-ais-pos')||1),transport_type:'beacon'});}catch(x){}"
    "});})();"
)


def more_block(p, picks, slab):
    cards = "\n".join(
        f'    <a href="{q["url"]}"{track_attrs(q, "keep_reading", i)}>'
        f'<span class="ais-more-r">{esc(q["ref"])} &middot; {nice_date(q["date"])}</span>'
        f'<span class="ais-more-t">{esc(q["title"])}</span>'
        f'<span class="ais-more-s">{esc(q["summary"])}</span></a>'
        for i, q in enumerate(picks, 1)
    )
    slab_map = {u: [content_id(by_url[u]), content_type(by_url[u])] for u in slab}
    script = TRACK_JS.replace("__MAP__", json.dumps(slab_map, separators=(",", ":")))
    return (
        f'<aside class="ais-more" aria-label="Keep reading">\n<style>{MORE_CSS}</style>\n'
        f'  <div class="ais-more-in">\n    <p class="ais-more-k">Keep reading</p>\n'
        f'    <div class="ais-more-g">\n{cards}\n    </div>\n'
        f'    <p class="ais-more-all"><a href="/articles/">All articles &rarr;</a>'
        f'<a href="/case-studies/">All case studies &rarr;</a></p>\n  </div>\n'
        f"<script>{script}</script>\n</aside>"
    )


FEED_LINK = '<link rel="alternate" type="application/rss+xml" title="AI Sustained" href="/feed.xml">'


def meta_of(text, pattern):
    m = re.search(pattern, text, re.S | re.I)
    return html.unescape(m.group(1).strip()) if m else ""


def head_block(text, url, title, desc, image, kind, crumbs, article=None):
    lines = [FEED_LINK]
    have = lambda key: re.search(r'(property|name)="' + re.escape(key) + '"', text)
    wanted = [
        ("property", "og:title", title),
        ("property", "og:description", desc),
        ("property", "og:type", kind),
        ("property", "og:url", HOST + url),
        ("property", "og:image", image),
        ("property", "og:site_name", "AI Sustained"),
        ("name", "twitter:card", "summary_large_image"),
        ("name", "twitter:title", title),
        ("name", "twitter:description", desc),
        ("name", "twitter:image", image),
    ]
    lines += [f'<meta {attr}="{key}" content="{esc(value)}">' for attr, key, value in wanted if not have(key)]
    if crumbs and "BreadcrumbList" not in text:
        data = {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": i + 1, "name": name, "item": HOST + path}
                for i, (name, path) in enumerate(crumbs)
            ],
        }
        lines.append('<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False) + "</script>")
    if article and not re.search(r'"@type"\s*:\s*"(Article|NewsArticle|BlogPosting)"', text):
        lines.append('<script type="application/ld+json">' + json.dumps(article, ensure_ascii=False) + "</script>")
    return "\n".join(lines)


# AI disclosure. Every article and case study says, in plain words and before
# the body text, that the prose is drafted with AI and who checked it; the
# full note sits at the foot. The policy lives at /ai-disclosure/, and the
# structured data points there too.
#
# The words describe the usual way a piece is made. A page made differently
# says so in its search-index.json entry and that wins at both ends:
#     "credit": {"short": "...", "full": "...", "cover": false}
# "short" is the line under the headline, "full" the note at the foot, and
# "cover": false leaves the cover caption alone. Never let the standard words
# stand on a page whose own text contradicts them (Issue 017a did until
# 19 Dec 2026).
AI_POLICY = HOST + "/ai-disclosure/"
CORRECTIONS = "kevin@ai-sustained.com"   # the address /ai-disclosure/ gives for corrections
AI_CSS = (
    ".ais-ai{box-sizing:border-box;display:block;max-width:100%;margin:18px 0 0;"
    "padding:9px 14px 9px 12px;border:1px solid rgba(242,236,217,.18);border-left:3px solid #E8FF3A;"
    "border-radius:6px;background:rgba(10,15,12,.92);color:#F2ECD9;text-align:left;position:relative;z-index:2}"
    ".ais-ai *{box-sizing:border-box}"
    ".ais-ai p{margin:0;max-width:none;font:400 13.5px/1.55 'Inter',system-ui,sans-serif;font-style:normal;"
    "letter-spacing:0;text-transform:none;color:#F2ECD9;overflow-wrap:break-word}"
    ".ais-ai-k{display:inline-block;margin-right:8px;font:600 10.5px/1.4 'JetBrains Mono',monospace;"
    "letter-spacing:.16em;text-transform:uppercase;color:#E8FF3A}"
    ".ais-ai a{color:#E8FF3A;text-decoration:none;border-bottom:1px solid rgba(232,255,58,.45)}"
    ".ais-ai a:hover,.ais-ai a:focus-visible{border-bottom-color:#E8FF3A}"
    ".ais-ai--foot{width:calc(100% - 32px);max-width:1100px;margin:40px auto 28px;padding:14px 18px 14px 16px}"
    ".ais-ai--foot p{font-size:14px}.ais-ai--foot p+p{margin-top:8px}"
    ".ais-ai-media{display:block;margin:6px 0 0;font:500 11px/1.5 'JetBrains Mono',monospace;letter-spacing:.06em;"
    "text-transform:none;color:rgba(242,236,217,.72)}"
    "figcaption .ais-ai-media{display:inline;margin:0;font:inherit;letter-spacing:inherit;text-transform:inherit;color:inherit}"
    "@media(max-width:640px){.ais-ai{margin-top:14px}.ais-ai p{font-size:13px}"
    ".ais-ai--foot{width:calc(100% - 24px);margin:32px auto 22px}}"
    "@media print{.ais-ai{background:none;color:#000;border-color:#000}.ais-ai p,.ais-ai-k,.ais-ai a{color:#000}}"
)
AI_LINK = '<a href="/ai-disclosure/">How we use AI</a>'


def credit(p):
    c = p.get("credit")
    return c if isinstance(c, dict) else {}


def ai_block(p):
    """The line under the headline: who drafted, who checked, and the policy link."""
    kind = "case study" if p["kind"] == "Case study" else "article"
    line = credit(p).get("short") or f"AI drafted this {kind}. Kevin Clubb edited it and checked the facts."
    return (
        f'<aside class="ais-ai" role="note" aria-label="AI disclosure">\n<style>{AI_CSS}</style>\n'
        f'<p><span class="ais-ai-k">AI disclosure</span>{esc(line)} {AI_LINK}</p>\n</aside>'
    )


def ai_foot_block(p):
    """The full note at the foot, with the editor and the corrections address."""
    kind = "case study" if p["kind"] == "Case study" else "article"
    source = (
        "from Kevin Clubb's notes on real project work, client details generalised"
        if kind == "case study"
        else "from Kevin Clubb's brief, sources and house style"
    )
    full = esc(credit(p)["full"]) if credit(p).get("full") else (
        f"This {kind} was drafted with AI tools (ChatGPT, Claude and Gemini) {source}. Kevin directed, edited and "
        "fact-checked it, and is responsible for every word. Cover images are AI-generated."
    )
    return (
        '<aside class="ais-ai ais-ai--foot" role="note" aria-label="AI disclosure in full">\n'
        f'<p><span class="ais-ai-k">AI disclosure</span>{full} {AI_LINK}</p>\n'
        f'<p>Edited by <a href="/#about">Kevin Clubb</a>. Spotted an error? Email '
        f'<a href="mailto:{CORRECTIONS}">{CORRECTIONS}</a> and the page will be corrected.</p>\n</aside>'
    )


# AI-made media is labelled where the reader meets it: the cover caption and
# the audio player. Both are wrapped in an ais-ai-media element so a re-run
# replaces them. A caption that already says how its picture was made, and a
# page whose credit sets "cover": false, are left alone.
MEDIA_RE = re.compile(r'\s*<(span|p) class="ais-ai-media">[\s\S]*?</\1>')
COVER_SAID = re.compile(r"(?i)generated|built in house|photograph")


def label_media(text, p):
    text = MEDIA_RE.sub("", text)
    if credit(p).get("cover", True):
        def cap(m):
            if COVER_SAID.search(m.group(2)) or "AI Sustained" not in m.group(2):
                return m.group(0)
            return f'{m.group(1)}{m.group(2).rstrip()} <span class="ais-ai-media">&middot; AI-generated image</span>{m.group(3)}'
        text = re.sub(
            r'(<figure class="hero-figure"[\s\S]*?<figcaption>)([\s\S]*?)(</figcaption>)', cap, text, count=1
        )
    # The commentary player: the label goes straight after the native <audio>, inside the listen block.
    m = re.search(r'<div class="listen"[^>]*>[\s\S]*?<audio\b[\s\S]*?</audio>', text)
    if m:
        text = (
            text[: m.end()]
            + '\n      <p class="ais-ai-media">Read by an AI voice. The script is under the player.</p>'
            + text[m.end():]
        )
    return text


# Subscribe bar. Issues 025 onward were written with a sign-up bar above the
# headline. It now lives inside the closing invitation (the .cta-slab), in
# place of that slab's Subscribe link, so the page opens with the editorial
# and still asks once. The bar's markup, consent line and script are untouched:
# the script finds it by id wherever it sits.
SUB_CSS = (
    ".cta-slab .sub-bar{background:rgba(10,15,12,.08);box-shadow:none;animation:none;margin:6px 0 22px;"
    "padding:14px 16px 12px;position:relative;z-index:1}"
    ".cta-slab .sub-bar::before{display:none}"
    ".cta-slab .sub-bar-copy{display:none}"
    ".cta-slab .sub-bar-action{flex:1 1 100%}"
    ".cta-slab .sub-bar-form{flex-wrap:wrap}"
    ".cta-slab .sub-bar-form input{flex:1 1 190px;min-width:0;min-height:44px}"
    ".cta-slab .sub-bar-form .sub-bar-btn{flex:0 1 auto;min-height:44px}"
    "@media(max-width:520px){.cta-slab .sub-bar-form .sub-bar-btn{flex:1 1 100%;justify-content:center}}"
    ".cta-slab .sub-bar p{max-width:none;margin:7px 0 0;font-size:11px;line-height:1.45}"
    ".cta-slab .sub-bar p.sub-bar-status{font-size:13px}"
)


def move_sub_bar(text):
    bar = re.search(r'[ \t]*<aside class="sub-bar" id="sub-top"[\s\S]*?</aside>\n?', text)
    slab = re.search(r'<section\b[^>]*class="cta-slab"[\s\S]*?</section>', text)
    if bar and slab and slab.start() <= bar.start() <= slab.end():
        # already moved: only keep its styles up to date
        return re.sub(r"(<!-- ais-sub:[^>]*-->\n\s*<style>)[\s\S]*?(</style>)", lambda m: m.group(1) + SUB_CSS + m.group(2), text, count=1)
    if not bar or not slab:
        return text
    block = (
        "    <!-- ais-sub: the sign-up bar, moved here from above the headline by build-discovery.py -->\n"
        f"    <style>{SUB_CSS}</style>\n" + bar.group(0).rstrip("\n") + "\n"
    )
    body = slab.group(0)
    # drop the slab's own Subscribe link: the form replaces it
    body = re.sub(r'[ \t]*<a\b[^>]*href="[^"]*#subscribe"[^>]*>[\s\S]*?</a>\n?', "", body, count=1)
    dock = re.search(r'[ \t]*<div class="cta-(?:dock|row)"', body)
    if not dock:
        return text
    body = body[: dock.start()] + block + body[dock.start():]
    text = text[: slab.start()] + body + text[slab.end():]
    return text[: bar.start()] + text[bar.end():]


def headline_end(text):
    """Index just after the headline and its standfirst (the <p> that follows the <h1>), or None."""
    b = text.find("<body")
    m = re.search(r"</h1>", text[b:])
    if not m:
        return None
    at = b + m.end()
    deck = re.match(r"\s*<p\b[^>]*>[\s\S]*?</p>", text[at:])
    return at + deck.end() if deck else at


def ensure_principles(text):
    """Point the page's Article structured data at the AI disclosure policy."""
    if '"publishingPrinciples"' in text:
        return text
    return re.sub(
        r'(\n?)(\s*)("publisher"\s*:)',
        lambda m: f'{m.group(1)}{m.group(2)}"publishingPrinciples": "{AI_POLICY}",{m.group(1) or " "}{m.group(2)}{m.group(3)}',
        text,
        count=1,
    )


def strip_markers(text):
    text = re.sub(r"\n<!-- ais-next:start -->[\s\S]*?<!-- ais-next:end -->", "", text)
    text = relations.MARKED.sub("", text)
    text = re.sub(r"\n<!-- ais-ai:start -->[\s\S]*?<!-- ais-ai:end -->", "", text)
    return re.sub(r"<!-- ais-(head|more|ai-foot|ai):start -->[\s\S]*?<!-- ais-\1:end -->\n?", "", text)


changed = []
for p in items:
    path = page_file(p["url"])
    text = ensure_ga_guard(strip_markers(read(path)))
    # The page's published date also stands as its modified date until edited.
    if '"dateModified"' not in text:
        text = re.sub(
            r'("datePublished"\s*:\s*"([^"]+)")', r'\1,\n  "dateModified": "\2"', text, count=1
        )
    title = meta_of(text, r'property="og:title"\s+content="([^"]*)"') or p["title"]
    desc = meta_of(text, r'name="description"\s+content="([^"]*)"') or p["summary"]
    image = meta_of(text, r'property="og:image"\s+content="([^"]*)"')
    if not image:
        folder = os.path.dirname(path)
        local = next((f for f in ("cover.jpg", "og.jpg") if os.path.exists(os.path.join(folder, f))), None)
        image = HOST + p["url"] + local if local else HOST + "/og-card.png"
    section = ("Case studies", "/case-studies/") if p["kind"] == "Case study" else ("Articles", "/articles/")
    article = {
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": p["title"],
        "description": desc,
        "image": image,
        "datePublished": p["date"],
        "dateModified": p["date"],
        "mainEntityOfPage": HOST + p["url"],
        "author": {"@type": "Person", "name": "Kevin Clubb", "url": HOST + "/"},
        "publishingPrinciples": AI_POLICY,
        "publisher": {
            "@type": "Organization",
            "name": "AI Sustained",
            "logo": {"@type": "ImageObject", "url": HOST + "/ai_sustained_logo.png"},
        },
    }
    head = head_block(
        text, p["url"], title, desc, image, "article", [("Home", "/"), section, (p["title"], p["url"])], article
    )
    text = between(text, "ais-head", head, r"</head>")
    # Onward links. Read next goes straight after the takeaway (pages without
    # one get none); Keep reading leaves out Read next and anything the
    # hand-written subscribe slab already links to.
    # A connected piece (content/relations.json) comes first, in the same space, and
    # nothing it links to is offered a second time below it.
    slab = slab_links(text)
    linked = rel.targets(p["url"])
    after = takeaway_end(text)
    nxt = read_next(p, list(slab) + linked) if after is not None else None
    onward = rel.marked(p["url"])
    if nxt:
        onward += f"\n<!-- ais-next:start -->\n{next_block(nxt)}\n<!-- ais-next:end -->"
    if onward and after is not None:
        text = text[:after] + ("\n" if onward.startswith("<!-- ais-rel") else "") + onward + text[after:]
    elif onward:
        # no takeaway on this template: the connected piece goes ahead of the closing note
        m = list(re.finditer(r"<footer\b", text))
        if m:
            text = text[: m[-1].start()] + onward + "\n" + text[m[-1].start():]
    picks = related(p, skip=set(slab) | set(linked) | ({nxt["url"]} if nxt else set()))
    text = between(text, "ais-ai-foot", ai_foot_block(p), r"<footer\b", last=True)
    text = between(text, "ais-more", more_block(p, picks, slab), r"<footer\b", last=True)
    # The editorial comes first: no outside-headline ticker, no sign-up bar above the headline.
    text = ticker.MARKS.sub("", text)
    text = move_sub_bar(text)
    # AI credit straight under the headline and standfirst, before any body text.
    at = headline_end(text)
    if at is None:
        raise SystemExit(f"no <h1> in {path}: cannot place the AI credit")
    text = text[:at] + f"\n<!-- ais-ai:start -->\n{ai_block(p)}\n<!-- ais-ai:end -->" + text[at:]
    text = label_media(text, p)
    text = ensure_principles(text)
    if write(path, text):
        changed.append(path)

# Films: the evidence behind a scenario goes under "How this was made", clear of the player and the transcript.
for url in rel.pages() + [u for u in (p["url"] for p in index if p.get("ref") == "Watch") if u not in rel.pages()]:
    if not re.fullmatch(r"/watch/[^/]+/", url) or not os.path.exists(page_file(url)):
        continue
    path = page_file(url)
    text = relations.MARKED.sub("", read(path))
    block = rel.marked(url)
    if block:
        m = re.search(r'\n[ \t]*<div class="kicker w-more">|\n</main>', text)
        if not m:
            raise SystemExit(f"no place for the connected piece in {path}")
        text = text[: m.start()] + "\n" + block + text[m.start():]
    if write(path, text):
        changed.append(path)

# Other indexable pages: feed link and any missing social tags.
for url in ("/", "/case-studies/", "/learn/", "/learn/score/", "/learn/programme/", "/learn/terms/", "/ledger/", "/advertise/", "/privacy/"):
    path = page_file(url)
    text = ensure_ga_guard(strip_markers(read(path)))
    title = meta_of(text, r"<title>(.*?)</title>")
    desc = meta_of(text, r'name="description"\s+content="([^"]*)"')
    image = meta_of(text, r'property="og:image"\s+content="([^"]*)"') or HOST + "/og-card.png"
    text = between(text, "ais-head", head_block(text, url, title, desc, image, "website", None), r"</head>")
    if not url.startswith("/learn/") and url != "/":
        text = ticker.ensure_ticker(text)
    if write(path, text):
        changed.append(path)

# ------------------------------------------------------------ articles index
articles = [p for p in items if p["kind"] == "Article"]
head_end = cases.index("<body")
shell_head = strip_markers(cases[:head_end])
style = re.search(r"<style>[\s\S]*?</style>", shell_head[shell_head.index('rel="stylesheet"'):]).group(0)
scripts = shell_head[: shell_head.index('<meta name="viewport"')]
topbar = re.search(r'<body>[\s\S]*?</header>\s*</div>', cases).group(0).replace(' class="active"', "")
topbar = topbar.replace('<a href="/#editorial">Editorial</a>', '<a href="/articles/" class="active">Editorial</a>')
tail = strip_markers(cases[cases.rindex('<footer class="brand-footer"'):]).replace(
    "AI Sustained · Case studies · 2026", "AI Sustained · Editorial · 2026"
)
A_TITLE = "All AI Sustained articles: plain-English AI for UK business"
A_DESC = (
    f"Every AI Sustained issue in one place: {len(articles)} plain-English articles on AI adoption, new models, "
    "safety, costs and what they mean for UK businesses. Newest first."
)
listing = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "AI Sustained articles",
    "url": HOST + "/articles/",
    "description": A_DESC,
    "isPartOf": {"@type": "WebSite", "name": "AI Sustained", "url": HOST},
    "breadcrumb": {
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": HOST + "/"},
            {"@type": "ListItem", "position": 2, "name": "Articles", "item": HOST + "/articles/"},
        ],
    },
    "mainEntity": {
        "@type": "ItemList",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "url": HOST + p["url"], "name": p["title"]}
            for i, p in enumerate(articles)
        ],
    },
}
# Topic label and read time per issue (same wording as the home catalogue).
HOME_META = {p["url"]: (p["card"]["mins"], html.unescape(p["card"]["label"])) for p in issues}

FEATURED = 6   # newest issues as full cards; the rest are compact archive rows (matches the home catalogue)


def article_card(i, p):
    c = p["card"]
    mins, label = c["mins"], html.unescape(c["label"])
    top = f'<span>{esc(p["ref"])}</span>' + (f'<span class="dot"></span><span>{esc(label)}</span>' if label else "")
    when = (f"{mins} min read &middot; " if mins else "") + f'<time datetime="{p["date"]}">{nice_date(p["date"])}</time>'
    row = i >= FEATURED
    data = f' data-issue="{issue_id(p)}" data-topic="{c["topic"]}" data-mins="{mins}"' + (" data-start" if c.get("start") else "")
    return (
        f'  <a class="cs-card{" is-row" if row else ""}"{data} href="{p["url"]}">\n'
        + (
            f'    <div class="c-img"><img src="{p["cover"]}" alt="{esc(p["alt"])}" loading="{"eager" if i < 3 else "lazy"}">'
            f'<span class="c-num">{esc(p["ref"])}</span></div>\n'
            if p["cover"]
            else ""
        )
        + f'    <div class="c-body">\n      <div class="c-meta">{top}<span class="muted">{when}</span></div>\n'
        f'      <h2>{esc(p["title"])}</h2>\n      <p class="blurb">{esc(p["summary"])}</p>\n'
        f'      <span class="c-cta">Read the article</span>\n    </div>\n  </a>'
    )


if [p["url"] for p in articles] != [p["url"] for p in issues]:
    raise SystemExit("archive: the article list and the issue records differ")
cards = "\n".join(article_card(i, p) for i, p in enumerate(articles[:FEATURED]))
if len(articles) > FEATURED:
    cards += (
        f'\n  <h2 class="ai-archive-head" id="arc-head">The archive <span class="n">&middot; {len(articles) - FEATURED} more</span></h2>\n'
        + "\n".join(article_card(i, p) for i, p in enumerate(articles) if i >= FEATURED)
    )
if [x[:4] + (None, x[5]) for x in inventory(cards, "cs-card")] != [x[:4] + (None, x[5]) for x in EXPECTED]:
    raise SystemExit("archive: the built list does not match the issue records")

# The archive's own controls: quick jumps, topic chips and Quick reads, moved here from the home page
# (19 Dec 2026). Every issue link is in the page as built. The three fixed jumps are ordinary links, so
# they work with scripts off; the chips, the count and Surprise me need the script, so they only show
# once it runs (html.arc-js). Counts come from the issue records.
_start = next((p for p in articles if p["card"].get("start")), None)
_short = min(articles, key=lambda p: p["card"]["mins"])   # the newest of the shortest


def arc_key(name, label, p):
    if not p:
        return ""
    return (
        f'    <a class="arc-key" data-jump="{name}" data-issue="{issue_id(p)}" href="{p["url"]}">'
        f'<span class="base"></span><span class="face">{label}</span></a>\n'
    )


def arc_chip(topic, label):
    # the count is written by the script (the chips only show once it runs), so the wording never changes with it
    return (
        f'    <button type="button" class="arc-chip" data-topic="{topic}" aria-pressed="{"true" if topic == "all" else "false"}">'
        f'{label} <span class="n"></span></button>\n'
    )


ARC_TOOLS = (
    f'<div class="arc-tools" id="arc-tools" data-quick="{QUICK_MAX}" data-featured="{FEATURED}">\n'
    '  <nav class="arc-keys" aria-label="Quick jumps">\n'
    + arc_key("latest", "Latest", articles[0])
    + arc_key("start", "Start here", _start)
    + arc_key("shortest", "Shortest read", _short)
    + '    <a class="arc-key" data-jump="surprise" href="/articles/" aria-label="Surprise me: open a random issue" hidden>'
    '<span class="base"></span><span class="face">Surprise me</span></a>\n'
    "  </nav>\n"
    '  <div class="arc-filter" role="group" aria-label="Filter issues by topic">\n'
    + arc_chip("all", "All")
    + "".join(arc_chip(t, lab) for t, lab in TOPICS.items())
    + '    <button type="button" class="arc-chip arc-quick" id="arc-quick" aria-pressed="false">Quick reads <span class="n"></span></button>\n'
    "  </div>\n"
    '  <p class="arc-count" id="arc-count" role="status" aria-live="polite"></p>\n'
    '  <div class="arc-empty" id="arc-empty" hidden><button type="button" class="arc-chip" id="arc-showall">Show all</button></div>\n'
    # the sentences the script writes, kept as page text so a translation can change the word order
    '  <div id="arc-words" hidden>\n'
    '    <span data-w="all">Showing all {n} issues</span>\n'
    '    <span data-w="topic1">Showing {n} issue in {topic}</span>\n'
    '    <span data-w="topicN">Showing {n} issues in {topic}</span>\n'
    f'    <span data-w="quick1">Showing {{n}} quick read, {QUICK_MAX} minutes or less</span>\n'
    f'    <span data-w="quickN">Showing {{n}} quick reads, {QUICK_MAX} minutes or less</span>\n'
    f'    <span data-w="quickTopic1">Showing {{n}} quick read in {{topic}}, {QUICK_MAX} minutes or less</span>\n'
    f'    <span data-w="quickTopicN">Showing {{n}} quick reads in {{topic}}, {QUICK_MAX} minutes or less</span>\n'
    '    <span data-w="none">No issues in {topic} yet</span>\n'
    '    <span data-w="noneQuick">No quick reads yet</span>\n'
    '    <span data-w="noneQuickTopic">No quick reads in {topic} yet</span>\n'
    '    <span data-w="more">&middot; {n} more</span>\n'
    "  </div>\n</div>"
)
ARC_CSS = (
    ".arc-tools{max-width:1320px;margin:0 auto;padding:6px 32px 0}"
    ".arc-keys{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px;padding:22px 22px 20px;border-radius:10px;"
    "background:linear-gradient(180deg,rgba(10,15,12,.62),rgba(10,15,12,.36));box-shadow:inset 0 3px 8px rgba(0,0,0,.45),0 1px 0 rgba(242,236,217,.08)}"
    ".arc-key{position:relative;display:block;height:58px;text-decoration:none;font:700 17px/1 'Space Grotesk',sans-serif;letter-spacing:.01em;"
    "user-select:none;-webkit-tap-highlight-color:transparent}"
    ".arc-key[hidden]{display:none}"
    ".arc-key .base{position:absolute;inset:0;border-radius:12px;background:linear-gradient(180deg,#9DB324,#6E7F14);"
    "box-shadow:0 14px 28px rgba(0,0,0,.5),0 2px 0 rgba(0,0,0,.35),inset 0 -2px 3px rgba(0,0,0,.3)}"
    ".arc-key .face{position:absolute;inset:0;border-radius:12px;display:flex;align-items:center;justify-content:center;text-align:center;"
    "padding:0 8px;color:#0A0F0C;background:linear-gradient(180deg,#F4FF7A,#E8FF3A 42%,#CFE62E);transform:translateY(-6px);"
    "box-shadow:inset 0 2px 1px rgba(255,255,255,.65),inset 0 -3px 4px rgba(110,127,20,.55);transition:transform .09s cubic-bezier(.4,0,.6,1)}"
    ".arc-key:hover .face{background:linear-gradient(180deg,#f8ff8f,#E8FF3A 46%,#CFE62E)}"
    ".arc-key:active .face{transform:translateY(-1px)}"
    ".arc-key:focus-visible{outline:none}.arc-key:focus-visible .face{outline:2px solid #F2ECD9;outline-offset:3px}"
    ".arc-filter{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:22px}"
    ".arc-chip{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:100px;border:1px solid rgba(242,236,217,.3);"
    "background:transparent;color:#F2ECD9;font:600 11px/1 'JetBrains Mono',monospace;letter-spacing:.14em;text-transform:uppercase;cursor:pointer;"
    "transition:background .15s,border-color .15s,color .15s}"
    ".arc-chip:hover{border-color:#E8FF3A}"
    ".arc-chip[aria-pressed=true]{background:#E8FF3A;border-color:#E8FF3A;color:#0A0F0C}"
    ".arc-chip .n{min-width:2ch;text-align:right;font-variant-numeric:tabular-nums;opacity:.65}"
    ".arc-chip:focus-visible{outline:2px solid #F2ECD9;outline-offset:3px}"
    ".arc-quick[aria-pressed=true]{background:#D8F3DC;border-color:#D8F3DC}"
    ".arc-count{margin:20px 0 0;min-height:20px;font:600 11px/20px 'JetBrains Mono',monospace;letter-spacing:.18em;text-transform:uppercase;color:rgba(242,236,217,.6)}"
    ".arc-empty{margin:14px 0 0}.arc-empty[hidden]{display:none}"
    ".ai-index .cs-card[hidden],.ai-archive-head[hidden]{display:none}"
    "html:not(.arc-js) .arc-filter,html:not(.arc-js) .arc-count,html:not(.arc-js) .arc-empty{display:none}"
    "@media(max-width:720px){.arc-tools{padding:0 18px}.arc-keys{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;padding:18px 14px 12px}"
    ".arc-key{font-size:15px}.arc-filter{gap:8px}.arc-chip{padding:0 13px;letter-spacing:.1em}}"
    "@media(prefers-reduced-motion:reduce){.arc-key .face,.arc-chip{transition:none}}"
)
# Filters the list that is already in the page. The address carries the view (?topic=security&quick=1),
# other parameters are kept, and it is replaced, never added to, so Back leaves the archive in one step.
# Events are the home catalogue's own (catalogue_filter, select_content): no new names or fields.
ARC_JS = r"""(function(){
  var root=document.documentElement,grid=document.getElementById('arc-grid'),tools=document.getElementById('arc-tools');
  if(!grid||!tools){root.classList.remove('arc-js');return;}
  var cards=[].slice.call(grid.querySelectorAll('a.cs-card'));
  try{init();}catch(err){root.classList.remove('arc-js');cards.forEach(function(c){c.hidden=false;});if(window.console&&console.error)console.error(err);}
  function init(){
    var W={};[].forEach.call(tools.querySelectorAll('#arc-words [data-w]'),function(e){W[e.getAttribute('data-w')]=e.textContent;});
    var chips=[].slice.call(tools.querySelectorAll('.arc-chip[data-topic]')),quickBtn=document.getElementById('arc-quick');
    var countEl=document.getElementById('arc-count'),emptyEl=document.getElementById('arc-empty'),head=document.getElementById('arc-head');
    var QUICK=parseInt(tools.getAttribute('data-quick'),10),FEATURED=parseInt(tools.getAttribute('data-featured'),10);
    var NAMES={};chips.forEach(function(c){NAMES[c.getAttribute('data-topic')]=c.firstChild.textContent.replace(/\s+$/,'');});
    var items=cards.map(function(c){return{card:c,issue:c.getAttribute('data-issue'),topic:c.getAttribute('data-topic'),mins:parseInt(c.getAttribute('data-mins'),10)};});
    var state={topic:'all',quick:false};
    chips.forEach(function(c){var t=c.getAttribute('data-topic');
      c.querySelector('.n').textContent=items.filter(function(it){return t==='all'||it.topic===t;}).length;});
    quickBtn.querySelector('.n').textContent=items.filter(function(it){return it.mins<=QUICK;}).length;
    function send(name,params){if(typeof gtag==='function'){try{gtag('event',name,params);}catch(e){}}}
    function fill(t,k){return String(t||'').replace('{n}',k).replace('{topic}',NAMES[state.topic]||'');}
    function matches(it){return(state.topic==='all'||it.topic===state.topic)&&(!state.quick||it.mins<=QUICK);}
    function summary(k){
      var t=state.topic!=='all';
      if(!k)return fill(state.quick?(t?W.noneQuickTopic:W.noneQuick):W.none,k);
      if(state.quick)return fill(t?(k===1?W.quickTopic1:W.quickTopicN):(k===1?W.quick1:W.quickN),k);
      return fill(t?(k===1?W.topic1:W.topicN):W.all,k);
    }
    function writeAddress(){
      try{var u=new URL(window.location.href);
        if(state.topic==='all')u.searchParams.delete('topic');else u.searchParams.set('topic',state.topic);
        if(state.quick)u.searchParams.set('quick','1');else u.searchParams.delete('quick');
        history.replaceState(history.state,'',u.pathname+u.search+u.hash);}catch(e){}
    }
    function apply(byReader){
      var k=0,firstRow=null;
      items.forEach(function(it){
        var on=matches(it),row=on&&k>=FEATURED;
        it.card.hidden=!on;it.card.classList.toggle('is-row',row);
        if(row&&!firstRow)firstRow=it.card;
        if(on)k++;
      });
      if(head){head.hidden=!firstRow;
        if(firstRow){head.querySelector('.n').textContent=fill(W.more,k-FEATURED);grid.insertBefore(head,firstRow);}}
      chips.forEach(function(c){c.setAttribute('aria-pressed',String(c.getAttribute('data-topic')===state.topic));});
      quickBtn.setAttribute('aria-pressed',String(state.quick));
      countEl.textContent=summary(k);
      emptyEl.hidden=k>0;
      if(byReader){writeAddress();send('catalogue_filter',{topic:state.topic,quick:state.quick?'on':'off',results:k});}
    }
    chips.forEach(function(c){c.addEventListener('click',function(){
      var t=c.getAttribute('data-topic');if(t===state.topic)return;state.topic=t;apply(true);});});
    quickBtn.addEventListener('click',function(){state.quick=!state.quick;apply(true);});
    document.getElementById('arc-showall').addEventListener('click',function(){state.topic='all';state.quick=false;apply(true);chips[0].focus();});

    function opened(it,source){send('select_content',{content_type:'article',content_id:'issue'+it.issue,source:source,position:items.indexOf(it)+1,topic:state.topic});}
    function onOpen(el,fn){el.addEventListener('click',fn);el.addEventListener('auxclick',function(e){if(e.button===1)fn(e);});}
    function byIssue(id){for(var i=0;i<items.length;i++)if(items[i].issue===id)return items[i];return null;}
    onOpen(grid,function(e){var a=e.target.closest?e.target.closest('a.cs-card'):null;if(a)opened(items[cards.indexOf(a)],'grid');});
    ['latest','start','shortest'].forEach(function(name){
      var k=tools.querySelector('[data-jump="'+name+'"]');if(!k)return;
      var it=byIssue(k.getAttribute('data-issue'));if(!it)return;
      var ref=it.card.querySelector('.c-meta span'),h=it.card.querySelector('h2');
      if(ref&&h)k.setAttribute('aria-label',k.textContent.trim()+': '+ref.textContent.trim()+', '+h.textContent.trim().replace(/\.$/,''));
      onOpen(k,function(){opened(it,'key_'+name);});});

    // Surprise me: chosen at the press. Never the newest, never the same one twice running.
    var surprise=tools.querySelector('[data-jump="surprise"]'),LAST='ais-surprise-last',lastIssue=null,pending=null;
    function getLast(){try{return sessionStorage.getItem(LAST)||lastIssue;}catch(e){return lastIssue;}}
    function setLast(v){lastIssue=v;try{sessionStorage.setItem(LAST,v);}catch(e){}}
    function pool(){var last=getLast(),p=items.slice(1).filter(function(it){return it.issue!==last;});return p.length?p:items.slice(1);}
    function arm(){if(pending)return;var p=pool();pending=p[Math.floor(Math.random()*p.length)];setLast(pending.issue);surprise.href=pending.card.getAttribute('href');}
    if(surprise&&items.length>1){
      var first=pool();surprise.href=first[Math.floor(Math.random()*first.length)].card.getAttribute('href');
      surprise.hidden=false;
      surprise.addEventListener('pointerdown',arm);
      surprise.addEventListener('keydown',function(e){if(e.key==='Enter')arm();});
      onOpen(surprise,function(){arm();var it=pending;pending=null;opened(it,'key_surprise');});
    }

    try{var q=new URLSearchParams(window.location.search);
      if(q.get('topic')!=='all'&&NAMES.hasOwnProperty(q.get('topic')))state.topic=q.get('topic');
      if(q.get('quick')==='1')state.quick=true;}catch(e){}
    apply(false);
  }
})();"""

# Frameless cards like the home catalogue (30 Nov 2026): the cover is the frame, text sits on the field.
AI_INDEX_CSS = """<style>
.hero.all-articles{grid-template-columns:minmax(0,1fr)}
.cs-grid.ai-index{display:grid;grid-template-columns:1fr;column-gap:32px;row-gap:0;padding-top:24px}
.ai-index .cs-card{background:none;border:0;border-radius:0;overflow:visible;margin-bottom:44px}
.ai-index a.cs-card:hover{transform:none;background:none;border-color:transparent;box-shadow:none}
.ai-index a.cs-card:active{transform:scale(.99)}
.ai-index a.cs-card:focus-visible{outline:2px solid var(--acid);outline-offset:6px;border-radius:12px}
.ai-index .c-img{aspect-ratio:16/9;border:0;border-radius:12px;background:rgba(10,15,12,.5);box-shadow:0 22px 44px -26px rgba(0,0,0,.75),0 0 0 1px rgba(242,236,217,.08);transition:transform .25s ease,box-shadow .25s ease}
.ai-index .c-img img{width:100%;height:100%;object-fit:cover;display:block}
.ai-index .c-num{display:none}
.ai-index a.cs-card:hover .c-img{transform:translateY(-4px);box-shadow:0 30px 54px -26px rgba(0,0,0,.8),0 0 0 1px rgba(232,255,58,.35),0 0 36px -8px rgba(232,255,58,.18)}
.ai-index a.cs-card:hover .c-img img{transform:scale(1.04)}
.ai-index .c-body{padding:18px 4px 0}
.ai-index .c-meta{font-size:11px;letter-spacing:.14em;gap:5px 10px;margin-bottom:10px;color:var(--mint)}
.ai-index .c-meta .dot{background:var(--mint)}
.ai-index .c-meta .muted{flex-basis:100%;letter-spacing:.1em}
.ai-index .cs-card h2{font-size:25px;margin-bottom:12px;text-decoration:underline 2px transparent;text-underline-offset:5px;transition:text-decoration-color .2s}
.ai-index a.cs-card:hover h2,.ai-index a.cs-card:focus-visible h2{text-decoration-color:var(--acid)}
.ai-index .cs-card p.blurb{flex:none;font-size:15px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;line-clamp:3;overflow:hidden}
.ai-index .c-cta{display:none}
.ai-archive-head{grid-column:1/-1;display:flex;align-items:baseline;gap:14px;margin:8px 0 10px;font:600 12px/1.2 'JetBrains Mono',monospace;letter-spacing:.22em;text-transform:uppercase;color:var(--acid)}
.ai-archive-head .n{color:var(--paper-60);letter-spacing:.14em}
.ai-index .cs-card.is-row{flex-direction:row;align-items:center;gap:18px;margin:0;padding:16px 0;border-top:1px solid rgba(242,236,217,.12)}
.ai-index .cs-card.is-row .c-img{flex:none;width:168px;border-radius:8px}
.ai-index a.cs-card.is-row:hover .c-img{transform:none}
.ai-index .cs-card.is-row .c-body{padding:0;min-width:0}
.ai-index .cs-card.is-row .c-meta{font-size:10px;margin-bottom:6px}
.ai-index .cs-card.is-row h2{font-size:19px;line-height:1.22;margin:0}
.ai-index .cs-card.is-row p.blurb{display:none}
@media (min-width:720px){.cs-grid.ai-index{grid-template-columns:repeat(4,1fr)}.ai-index .cs-card{grid-column:span 2}.ai-index .cs-card.is-row{grid-column:1/-1}}
@media (min-width:1080px){.cs-grid.ai-index{grid-template-columns:repeat(6,1fr)}.ai-index .cs-card{grid-column:span 2}.ai-index .cs-card.is-row{grid-column:span 3}}
@media (max-width:719px){.ai-index .cs-card h2{font-size:23px}.ai-index .cs-card.is-row{gap:14px;padding:14px 0;align-items:flex-start}.ai-index .cs-card.is-row .c-img{width:112px;border-radius:6px}.ai-index .cs-card.is-row .c-meta{font-size:9.5px;letter-spacing:.12em;gap:3px 8px}.ai-index .cs-card.is-row h2{font-size:16.5px}}
@media (prefers-reduced-motion:reduce){.ai-index a.cs-card:hover .c-img,.ai-index a.cs-card:hover .c-img img{transform:none}}
</style>"""
page = f"""<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="UTF-8">
{scripts[scripts.index('<meta charset="UTF-8">') + len('<meta charset="UTF-8">'):].strip()}
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<!-- Generated by scripts/build-discovery.py from search-index.json. Do not edit by hand. -->
<title>{esc(A_TITLE)}</title>
<meta name="description" content="{esc(A_DESC)}">
<meta name="author" content="Kevin Clubb">
<link rel="canonical" href="{HOST}/articles/">
<meta name="robots" content="index, follow">
<meta property="og:title" content="{esc(A_TITLE)}">
<meta property="og:description" content="{esc(A_DESC)}">
<meta property="og:type" content="website">
<meta property="og:image" content="{HOST}/og-card.png">
<meta property="og:url" content="{HOST}/articles/">
<meta property="og:site_name" content="AI Sustained">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(A_TITLE)}">
<meta name="twitter:description" content="{esc(A_DESC)}">
<meta name="twitter:image" content="{HOST}/og-card.png">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="apple-touch-icon" sizes="180x180" href="/favicon-180.png">
<link rel="icon" type="image/png" sizes="512x512" href="/favicon-512.png">
<meta name="theme-color" content="#1B4332">
{FEED_LINK}
<script type="application/ld+json">{json.dumps(listing, ensure_ascii=False)}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Fraunces:ital,opsz,wght@0,9..144,600;0,9..144,700;1,9..144,400;1,9..144,500;1,9..144,600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
{style}
{AI_INDEX_CSS}
<style>{ARC_CSS}</style>
<script>document.documentElement.classList.add('arc-js');</script>
</head>
{topbar}
<header class="hero all-articles">
  <div class="hero-copy">
    <div class="breadcrumb"><a href="/">Home</a> &nbsp;/&nbsp; Articles</div>
    <div class="hero-kicker">Editorial · Every issue</div>
    <h1>Every issue, <em>newest first</em>.</h1>
    <p class="deck">{len(articles)} plain-English pieces on what AI is doing, what it costs and what it changes for people at work in the UK. For the builds behind the arguments, see the <a href="/case-studies/" style="color:var(--acid)">case studies</a>.</p>
  </div>
</header>
{ARC_TOOLS}
<section class="cs-grid ai-index" id="arc-grid">
{cards}
</section>
<script>{ARC_JS}</script>
{tail}"""
if write("articles/index.html", ticker.ensure_ticker(ensure_ga_guard(page))):
    changed.append("articles/index.html")

# ---------------------------------------------------------------- navigation
# Every hand-written English page gets its links and its compact menu from scripts/nav.py. The Breaking
# pages are written by build-news.py from the same module, and the translated pages by i18n.py.
NAV_SKIP = ("es/", "news/", "learn/", "advertise/", "assets/", "docs/", "resource/", "content/", "i18n/", "scripts/", "functions/", "_hold/", "node_modules/", "cover-set/", "data/")
nav_shells = {}
for _d, _dirs, _files in os.walk("."):
    _rel = os.path.relpath(_d, ".").replace(os.sep, "/") + "/"
    _rel = "" if _rel == "./" else _rel
    if _rel.startswith(NAV_SKIP) or "/." in "/" + _rel:
        _dirs[:] = []
        continue
    if "index.html" not in _files:
        continue
    _path = _rel + "index.html"
    _text = read(_path)
    if _rel == "" or _rel.startswith("watch/"):
        # Home leads with the site's own dated story, and a film page with the film: no outside-headline ticker (20 Dec 2026).
        _text = ticker.MARKS.sub("", _text)
    _new, _shell = nav.apply(_text, "/" + _rel)
    if _shell:
        nav_shells[_shell] = nav_shells.get(_shell, 0) + 1
    if (_shell or _new != read(_path)) and write(_path, _new) and _path not in changed:
        changed.append(_path)
print("   navigation:", ", ".join(f"{n} {k}" for k, n in sorted(nav_shells.items())))

# ---------------------------------------------------------------------- feed
def rfc822(iso):
    d = datetime.datetime.fromisoformat(iso + "T08:00:00+00:00")
    return d.strftime("%a, %d %b %Y %H:%M:%S +0000")


# Films (search-index.json entries with "ref": "Watch" and a page of their own) are in the feed too, as "Film"
# (20 Dec 2026). They are not in `items`: nothing else in this script treats a film as an article.
films = [dict(p, kind="Film") for p in index if p.get("ref") == "Watch" and p["url"].count("/") == 3]
feed_list = sorted(items + films, key=lambda p: p["date"], reverse=True)
feed_items = "\n".join(
    f"  <item>\n    <title>{html.escape(html.unescape(p['title']))}</title>\n    <link>{HOST}{p['url']}</link>\n"
    f"    <guid isPermaLink=\"true\">{HOST}{p['url']}</guid>\n    <pubDate>{rfc822(p['date'])}</pubDate>\n"
    f"    <category>{p['kind']}</category>\n"
    f"    <description>{html.escape(html.unescape(p['summary']))}</description>\n  </item>"
    for p in feed_list
)
feed = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>AI Sustained</title>
  <link>{HOST}/</link>
  <atom:link href="{HOST}/feed.xml" rel="self" type="application/rss+xml"/>
  <description>AI that survives Monday morning. Plain-English articles and real case studies on AI at work in the UK, by Kevin Clubb.</description>
  <language>en-gb</language>
  <lastBuildDate>{rfc822(feed_list[0]['date'])}</lastBuildDate>
{feed_items}
</channel>
</rss>
"""
if write("feed.xml", feed):
    changed.append("feed.xml")

# ------------------------------------------------------------------- sitemap
LD_BLOCK = re.compile(r'<script[^>]+application/ld\+json[^>]*>([\s\S]*?)</script>')


def page_data(path):
    """Every structured-data object on a page, flattened (a page may carry one object, a list or an @graph)."""
    out = []
    for raw in LD_BLOCK.findall(read(path)):
        try:
            data = json.loads(raw)
        except ValueError:
            continue
        for obj in data if isinstance(data, list) else data.get("@graph", [data]):
            if isinstance(obj, dict):
                out.append(obj)
    return out


def last_changed(path):
    """The day the page's own content last changed.

    A piece with a date in its structured data (dateModified, else datePublished or uploadDate) uses that: a
    rebuild of every header is not a change to the article, and a sitemap in which every page changed on the
    same day tells a search engine nothing (20 Dec 2026). Pages with no such date (home, the indexes, the
    games) use the day of their last commit."""
    days = []
    for obj in page_data(path):
        for key in ("dateModified", "datePublished", "uploadDate"):
            if isinstance(obj.get(key), str) and re.match(r"\d{4}-\d\d-\d\d", obj[key]):
                days.append(obj[key][:10])
                break
    if days:
        return max(days)
    dirty = subprocess.run(["git", "status", "--porcelain", "--", path], capture_output=True, text=True).stdout
    if dirty.strip():
        return TODAY
    out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", path], capture_output=True, text=True).stdout
    return out.strip() or TODAY


def video_rows(path):
    """Google's video sitemap entry for each film on a page, read from the page's own VideoObject."""
    rows = []
    for obj in page_data(path):
        if obj.get("@type") != "VideoObject" or not obj.get("contentUrl"):
            continue
        thumb = obj.get("thumbnailUrl")
        thumb = thumb[0] if isinstance(thumb, list) else thumb
        secs = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", obj.get("duration") or "")
        rows.append("    <video:video>")
        rows.append(f"      <video:thumbnail_loc>{html.escape(thumb)}</video:thumbnail_loc>")
        rows.append(f"      <video:title>{html.escape(obj['name'])}</video:title>")
        rows.append(f"      <video:description>{html.escape(obj['description'][:2000])}</video:description>")
        rows.append(f"      <video:content_loc>{html.escape(obj['contentUrl'])}</video:content_loc>")
        if secs and any(secs.groups()):
            h, m, sec = (int(x or 0) for x in secs.groups())
            rows.append(f"      <video:duration>{h * 3600 + m * 60 + sec}</video:duration>")
        if obj.get("uploadDate"):
            rows.append(f"      <video:publication_date>{obj['uploadDate']}</video:publication_date>")
        rows.append("    </video:video>")
    return rows


sitemap = read("sitemap.xml")
# Translated pages are listed by scripts/i18n.py between its own markers. Keep
# those blocks exactly as they are and never copy their entries into the main
# list: before 19 Dec 2026 every run of this script followed by the i18n build
# listed each translated page once more.
I18N_BLOCK = re.compile(r"[ \t]*<!-- ais-i18n:([\w-]+) -->[\s\S]*?<!-- /ais-i18n:\1 -->\n?")
i18n_blocks = [m.group(0) for m in I18N_BLOCK.finditer(sitemap)]
in_blocks = set(re.findall(r"<loc>([^<]+)</loc>", "".join(i18n_blocks)))
entries = re.findall(r"<url>([\s\S]*?)</url>", I18N_BLOCK.sub("", sitemap))
rows, seen = [], set()
for entry in entries:
    loc = re.search(r"<loc>([^<]+)</loc>", entry).group(1)
    if loc in seen or loc in in_blocks:
        continue   # one entry per address
    freq = re.search(r"<changefreq>([^<]+)", entry)
    prio = re.search(r"<priority>([^<]+)", entry)
    rows.append((loc, freq.group(1) if freq else "monthly", prio.group(1) if prio else "0.7"))
    seen.add(loc)
for loc, freq, prio in ((HOST + "/articles/", "weekly", "0.9"),):
    if loc not in seen:
        rows.insert(2, (loc, freq, prio))
        seen.add(loc)
for p in items:
    if HOST + p["url"] not in seen:
        rows.append((HOST + p["url"], "monthly", "0.8"))
out = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
]
for loc, freq, prio in rows:
    out += [
        "  <url>",
        f"    <loc>{loc}</loc>",
        f"    <lastmod>{last_changed(page_file(loc[len(HOST):]))}</lastmod>",
        f"    <changefreq>{freq}</changefreq>",
        f"    <priority>{prio}</priority>",
        *video_rows(page_file(loc[len(HOST):])),
        "  </url>",
    ]
out += [b.rstrip("\n") for b in i18n_blocks]
out.append("</urlset>\n")
if write("sitemap.xml", "\n".join(out)):
    changed.append("sitemap.xml")

# ------------------------------------------------------------------ llms.txt
llms = read("llms.txt")
missing = [p for p in items if HOST + p["url"] not in llms]
if missing or "/feed.xml" not in llms:
    extra = []
    if missing:
        extra.append("\n## More from the archive")
        extra += [f"- [{html.unescape(p['title'])}]({HOST}{p['url']}): {html.unescape(p['summary'])}" for p in missing]
    if "/feed.xml" not in llms:
        extra += [
            "\n## Find everything",
            f"- [All articles]({HOST}/articles/): every issue, newest first.",
            f"- [RSS feed]({HOST}/feed.xml): articles and case studies as they are published.",
            f"- [Sitemap]({HOST}/sitemap.xml)",
        ]
    if write("llms.txt", llms.rstrip("\n") + "\n" + "\n".join(extra) + "\n"):
        changed.append("llms.txt")

print(f"{len(items)} pieces ({len(articles)} articles); {len(changed)} files written")
for path in changed:
    print("  ", path)
