#!/usr/bin/env python3
"""The home page's dated lead and its "More Breaking" list.

build-news.py calls this on every run (the daily job included), because the lead
is chosen from what is published at that moment:

  1. a dated override in content/home.json, until it expires
  2. the newest Breaking story published, or materially updated, in the last
     `lead_hours` (36 by default)
  3. the newest editorial, while it is younger than `editorial_days`
  4. one piece from the reviewed `pool` in content/home.json, turned by the
     London date and labelled as archive material

Nothing is invented: a missing figure, caption or "what it means" line is left
out, never written here. The label is neutral ("Latest from Breaking") and the
date is absolute, so a missed build never calls yesterday's story today's news.

The blocks are written between <!-- ais-home:NAME:start --> and
<!-- ais-home:NAME:end --> in index.html, and kept per language in
data/home-lead.json. i18n.py lifts them out of the English page before it
translates and puts the language's own block back, so their words are not
translation units. build-discovery.py reads "exclude" from the same file so the
six editorial links never repeat the lead. Never hand-edit between the markers.
"""
import datetime
import html
import json
import os
import re
from zoneinfo import ZoneInfo

UK = ZoneInfo("Europe/London")
UTC = datetime.timezone.utc
CONFIG = os.path.join("content", "home.json")
STATE = os.path.join("data", "home-lead.json")
NAMES = ("lead", "more")
REGION = re.compile(r"[ \t]*<!-- ais-home:(\w+):start -->[\s\S]*?<!-- ais-home:\1:end -->\n?")
HOLD = "<!-- ais-home:%s -->"
MORE_MAX = 8
HOME_LINKS = 3   # compact editorial links under the front page

MONTHS = {
    "en": "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(),
    "es": "ene feb mar abr may jun jul ago sept oct nov dic".split(),
}
WORDS = {
    "en": {
        "news": "Latest news", "updated": "Updated", "editorial": "Latest editorial", "archive": "From the archive",
        "override": "Editor's choice", "read_story": "Read the story", "read_editorial": "Read the editorial",
        "impact": "What it means", "pair": "The editorial behind it", "more": "More news", "one": "1 story", "many": "{n} stories",
        "all": "Every news story", "min": "{n} min read", "lead": "The lead story",
        "back_one": "1 new in News since your last visit", "back_many": "{n} new in News since your last visit",
        "back_none": "Nothing new in News since your last visit.", "back_ed": "Latest editorial, {d}", "back_arc": "The archive",
        "back_forget": "Forget my place", "back_why": "The time of your last News visit is kept in this browser only. This deletes it.",
        "f_plate": "The Daily News", "f_edition": "6 pm edition", "f_latest": "Latest news", "f_auto": "Automated and unedited.",
        "f_how": "How we use AI", "f_open": "Open the edition", "f_allnews": "Every news story",
        "f_case": "Case study", "f_case_go": "Read the case study", "f_film": "Short film", "f_film_new": "New film",
        "f_film_go": "Watch the film", "f_today": "Today on AI Sustained",
    },
    "es": {
        "news": "Últimas noticias", "updated": "Actualizado", "editorial": "Último editorial", "archive": "Del archivo",
        "override": "Selección del editor", "read_story": "Leer la noticia", "read_editorial": "Leer el editorial",
        "impact": "Qué significa", "pair": "El editorial que lo explica", "more": "Más noticias", "one": "1 noticia", "many": "{n} noticias",
        "all": "Todas las noticias", "min": "{n} min de lectura", "lead": "La noticia principal",
        "back_one": "1 nueva en Noticias desde tu última visita", "back_many": "{n} nuevas en Noticias desde tu última visita",
        "back_none": "Nada nuevo en Noticias desde tu última visita.", "back_ed": "Último editorial, {d}", "back_arc": "El archivo",
        "back_forget": "Olvidar mi sitio", "back_why": "La hora de tu última visita a Noticias se guarda solo en este navegador. Esto la borra.",
        "f_plate": "Las Noticias del Día", "f_edition": "edición de las 18:00", "f_latest": "Últimas noticias", "f_auto": "Automática y sin editar. En inglés.",
        "f_how": "Cómo usamos la IA", "f_open": "Abrir la edición", "f_allnews": "Todas las noticias",
        "f_case": "Caso práctico", "f_case_go": "Leer el caso práctico", "f_film": "Cortometraje", "f_film_new": "Nueva película",
        "f_film_go": "Ver la película", "f_today": "Hoy en AI Sustained",
    },
}


def esc(t):
    return html.escape(str(t), quote=True)


def day(d, lang):
    local = d.astimezone(UK) if isinstance(d, datetime.datetime) else d
    return f"{local.day} {MONTHS.get(lang, MONTHS['en'])[local.month - 1]} {local.year}"


def config():
    cfg = {"lead_hours": 36, "editorial_days": 14, "override": None, "pick": None, "pool": []}
    if os.path.exists(CONFIG):
        cfg.update({k: v for k, v in json.load(open(CONFIG, encoding="utf-8")).items() if k in cfg})
    return cfg


def as_time(value):
    if not value:
        return None
    try:
        d = datetime.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=UTC)


def issues():
    """Published issues, newest first, from search-index.json (the one entry per issue)."""
    pages = json.load(open("search-index.json", encoding="utf-8"))["pages"]
    out = [p for p in pages if isinstance(p, dict) and p.get("card") and p.get("url", "").startswith("/articles/")]
    return sorted(out, key=lambda p: (p["date"], p["ref"]), reverse=True)


def choose(stories, now, cfg=None, issue_list=None):
    """Which piece leads. stories: build-news.py's list (drafts and untitled files are already left out).
    Returns {"kind": news|editorial|archive|override, "url", "updated": bool} or None."""
    cfg = cfg or config()
    issue_list = issues() if issue_list is None else issue_list
    live = [s for s in stories if s["published"] <= now and s.get("status") != "withdrawn"]
    known = {s["url"] for s in live} | {p["url"] for p in issue_list}
    o = cfg.get("override") or {}
    until = as_time(o.get("until"))
    if o.get("url") in known and until and now < until:
        return {"kind": "override", "url": o["url"], "updated": False}
    window = datetime.timedelta(hours=float(cfg["lead_hours"]))
    fresh = []
    for s in live:
        up = s.get("updated")
        at = up if up and up > s["published"] and up <= now else s["published"]
        if now - at <= window:
            fresh.append((at, s["slug"], s, at != s["published"]))
    if fresh:
        at, _slug, s, updated = sorted(fresh, key=lambda x: (x[0], x[1]), reverse=True)[0]
        return {"kind": "news", "url": s["url"], "updated": updated}
    today = now.astimezone(UK).date()
    if issue_list:
        newest = issue_list[0]
        if (today - datetime.date.fromisoformat(newest["date"])).days <= int(cfg["editorial_days"]):
            return {"kind": "editorial", "url": newest["url"], "updated": False}
    pool = [u for u in cfg.get("pool") or [] if u in known and u not in {p["url"] for p in issue_list[:6]}]
    if pool:
        return {"kind": "archive", "url": pool[today.toordinal() % len(pool)], "updated": False}
    if issue_list:
        return {"kind": "editorial", "url": issue_list[0]["url"], "updated": False}
    return None


def _translated_issue(p, lang):
    """A translated issue's own headline and description, read from the built page; None if there is no such page."""
    path = os.path.join(lang, p["url"].strip("/"), "index.html")
    if not os.path.isfile(path):
        return None
    text = open(path, encoding="utf-8").read()
    h1 = re.search(r"<h1[^>]*>([\s\S]*?)</h1>", text)
    desc = re.search(r'<meta name="description" content="([^"]*)"', text)
    if not h1:
        return None
    title = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", h1.group(1))).strip()
    return {"title": title, "deck": desc.group(1) if desc else ""}


def lead_block(choice, stories, lang, pair=None, issue_list=None):
    """The lead as HTML. Words inside are already escaped; hrefs are the English addresses (i18n.py localises them)."""
    w = WORDS.get(lang, WORDS["en"])
    issue_list = issues() if issue_list is None else issue_list
    if not choice:
        return ""
    s = next((x for x in stories if x["url"] == choice["url"]), None)
    extra = fig = ""
    if s:
        label = w["override"] if choice["kind"] == "override" else w["news"]
        at = s["updated"] if choice.get("updated") and s.get("updated") else s["published"]
        stamp = (w["updated"] + " " if choice.get("updated") else "") + day(at, lang)
        when = f'<time datetime="{at.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")}">{esc(stamp)}</time>'
        title, go, cls = esc(s.get("headline") or s["title"]), w["read_story"], "lead--news"
        if s.get("impact"):
            extra = f'<p class="lead-impact"><b>{w["impact"]}:</b> {esc(s["impact"])}</p>'
        if s.get("hero") and s.get("hero_label"):
            fig = f'<p class="lead-fig"><b>{esc(s["hero"])}</b> <span>{esc(s["hero_label"])}</span></p>'
    else:
        p = next((x for x in issue_list if x["url"] == choice["url"]), None)
        if not p:
            return ""
        tr = _translated_issue(p, lang) if lang != "en" else None
        label = {"override": w["override"], "archive": w["archive"]}.get(choice["kind"], w["editorial"])
        d = datetime.date.fromisoformat(p["date"])
        when = f'<span>{esc(p["ref"])}</span> <i aria-hidden="true">·</i> <time datetime="{p["date"]}">{esc(day(d, lang))}</time>'
        # card text in search-index.json is HTML already (entities allowed), written out as it stands
        title = esc(tr["title"]) if tr else (p["card"].get("title") or p["title"])
        deck = esc(tr["deck"]) if tr else p["card"]["deck"]
        go, cls = w["read_editorial"], "lead--editorial"
        extra = f'<p class="lead-impact">{deck}</p>' if deck else ""
    quiet = ""
    if pair and pair.get("url") and pair["url"] != choice["url"]:
        quiet = f'<p class="lead-pair"><a href="{esc(pair["url"])}">{w["pair"]}: {pair["title"]} <span aria-hidden="true">&rarr;</span></a></p>'
    url = esc(choice["url"])
    return (
        f'<article class="lead {cls}" aria-labelledby="lead-h">\n'
        f'      <p class="lead-k"><b>{label}</b> <i aria-hidden="true">·</i> {when}</p>\n'
        f'      <h2 class="lead-h" id="lead-h"><a href="{url}">{title}</a></h2>\n'
        f'      <a class="btn-tone lead-go" href="{url}" aria-describedby="lead-h"><span class="face">{go}</span></a>\n'
        + (f"      {extra}\n" if extra else "")
        + (f"      {fig}\n" if fig else "")
        + (f"      {quiet}\n" if quiet else "")
        + "    </article>"
    )


def more_block(choice, stories, lang, now):
    """Up to eight other published headlines, closed until the reader opens it. No clipped text, nothing moves."""
    w = WORDS.get(lang, WORDS["en"])
    rest = [s for s in stories if s["published"] <= now and not (choice and s["url"] == choice["url"])][:MORE_MAX]
    back = back_block(stories, lang, now)
    if not rest:
        return back.rstrip()
    count = w["one"] if len(rest) == 1 else w["many"].format(n=len(rest))
    rows = "\n".join(
        f'        <li><a href="{esc(s["url"])}"><time datetime="{s["published"].astimezone(UTC).strftime("%Y-%m-%d")}">'
        f'{esc(day(s["published"], lang))}</time><span>{esc(s.get("headline") or s["title"])}</span></a></li>'
        for s in rest
    )
    return (
        back + '<details class="more-brk" id="more-breaking">\n'
        f'      <summary><span class="more-brk-k">{w["more"]}</span> <span class="more-brk-n">· {count}</span>'
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary>\n'
        f'      <ul>\n{rows}\n      </ul>\n'
        f'      <p class="more-brk-all"><a href="/news/">{w["all"]} <span aria-hidden="true">&rarr;</span></a></p>\n'
        "    </details>"
    )


# ---------------------------------------------------------------------------------------------------------------
# The front page (29 Dec 2026): four tiles under the slogan, written into the "lead" block. The newest editorial
# leads (Kevin's choice: his own writing fronts the site), The Daily News sits beside it, then one case study and
# the newest film. The game of the day is the Daily block under it, which the page's own script arranges.
# ---------------------------------------------------------------------------------------------------------------
CASE_DAYS = 14   # how long the newest case study holds its tile before the nine take turns, one a week
FILM_NEW_DAYS = 14   # how long a film is labelled as new
NEWS_ROWS = 5


def _pages():
    return [p for p in json.load(open("search-index.json", encoding="utf-8"))["pages"] if isinstance(p, dict)]


def cases(pages=None):
    """Published case studies, newest first, from search-index.json."""
    pages = _pages() if pages is None else pages
    out = [p for p in pages if p.get("type") == "Case study" and re.match(r"/case-studies/[^/]+/$", p.get("url", ""))]
    return sorted(out, key=lambda p: (p["date"], p["ref"]), reverse=True)


def films(pages=None):
    """Published films, newest first, from search-index.json."""
    pages = _pages() if pages is None else pages
    out = [p for p in pages if re.match(r"/watch/[^/]+/$", p.get("url", ""))]
    return sorted(out, key=lambda p: (p["date"], p["url"]), reverse=True)


def pick_case(case_list, today):
    """The newest case study for its first CASE_DAYS days, then a different one each week, in turn."""
    if not case_list:
        return None
    newest = case_list[0]
    try:
        if (today - datetime.date.fromisoformat(newest["date"])).days <= CASE_DAYS:
            return newest
    except ValueError:
        pass
    return case_list[(today.toordinal() // 7) % len(case_list)]


def _picture(url, names):
    """The first of these picture files that the page's folder holds, as a site address; '' if it has none."""
    folder = url.strip("/")
    for name in names:
        if os.path.isfile(os.path.join(folder, name)):
            return f"/{folder}/{name}"
    return ""


def choose_front(now, cfg=None, issue_list=None):
    """Which editorial leads the front page: a dated override to an issue, the newest issue while it is younger than
    `editorial_days`, then one from the reviewed pool by London date. A news story never leads."""
    return choose([], now, cfg, issue_list)


def _news_tile(stories, lang, now, edition):
    """The Daily News tile: the newest edition's stories in its own order, or the newest stories if there is none yet.
    Headlines are escaped here. In another language a story with no translation keeps its English headline."""
    w = WORDS.get(lang, WORDS["en"])
    by = {s["slug"]: s for s in stories}
    if edition and edition.get("items"):
        rows = [by.get(x["story"]["slug"], x["story"]) for x in edition["items"]][:NEWS_ROWS]
        at = edition["published"]
        plate, sub, go = w["f_plate"], f'{day(at, lang)} · {w["f_edition"]}', w["f_open"]
        note = f'<p class="ft-auto">{esc(w["f_auto"])} <a href="/ai-disclosure/">{esc(w["f_how"])}</a></p>'
    else:
        rows = [s for s in stories if s["published"] <= now and s.get("status") != "withdrawn"][:NEWS_ROWS]
        if not rows:
            return ""
        at = rows[0]["published"]
        plate, sub, go, note = w["f_latest"], day(at, lang), w["f_allnews"], ""
    stamp = at.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")

    def link(s, inner):
        english = ' hreflang="en" lang="en"' if lang != "en" and not s.get("translated") else ""
        return f'<a href="{esc(s["url"])}"{english}>{inner}</a>'

    top = rows[0]
    stat = ""
    if top.get("hero") and top.get("hero_label"):
        stat = f'<span class="ft-stat"><b>{esc(top["hero"])}</b> {esc(top["hero_label"])}</span>'
    first = link(top, f'<span class="ft-top-h">{esc(top.get("headline") or top["title"])}</span>{stat}')
    rest = "\n".join(
        f'          <li>{link(s, "<span>" + esc(s.get("headline") or s["title"]) + "</span>")}</li>' for s in rows[1:]
    )
    return (
        '      <section class="ft ft-news" aria-labelledby="ft-news-h">\n'
        f'        <p class="ft-plate"><a href="/news/" id="ft-news-h">{esc(plate)}</a> <time datetime="{stamp}">{esc(sub)}</time></p>\n'
        f'        <p class="ft-top">{first}</p>\n'
        + (f'        <ol class="ft-rows" start="2">\n{rest}\n        </ol>\n' if rest else "")
        + (f"        {note}\n" if note else "")
        + f'        <a class="ft-go ft-go--ink" href="/news/">{esc(go)} <span aria-hidden="true">&rarr;</span></a>\n'
        "      </section>\n"
    )


def _plain_tile(kind, p, lang, label, go, pic, play=False):
    """A case study or film tile: one link, with the page's own picture if it has one. These pages are English only."""
    english = ' hreflang="en"' if lang != "en" else ""
    words = ' lang="en"' if lang != "en" else ""
    d = ""
    try:
        d = f' <i aria-hidden="true">·</i> <time datetime="{p["date"]}">{esc(day(datetime.date.fromisoformat(p["date"]), lang))}</time>'
    except ValueError:
        pass
    art = ""
    if pic:
        art = (f'        <span class="ft-pic{" ft-pic--play" if play else ""}"><img src="{esc(pic)}" alt="" loading="lazy" decoding="async" width="640" height="360">'
               + ("<i aria-hidden=\"true\"></i>" if play else "") + "</span>\n")
    if kind == "case":   # "Case study 009": the number from the record, the words in the page's language
        number = re.sub(r"\D", "", p.get("ref", ""))
        label, d = (f"{label} {number}" if number else label), ""
    return (
        f'      <a class="ft ft-{kind}" href="{esc(p["url"])}"{english}>\n'
        + art
        + f'        <span class="ft-k"><b>{esc(label)}</b>{d}</span>\n'
        f'        <span class="ft-h"{words}>{esc(p["title"])}</span>\n'
        + (f'        <span class="ft-d"{words}>{esc(p["summary"])}</span>\n' if p.get("summary") else "")
        + f'        <span class="ft-go">{esc(go)} <span aria-hidden="true">&rarr;</span></span>\n'
        "      </a>\n"
    )


def front_block(choice, stories, lang, now, edition=None, issue_list=None, pages=None):
    """The front page's four tiles as HTML. Nothing is invented: a tile with nothing to show is left out."""
    w = WORDS.get(lang, WORDS["en"])
    issue_list = issues() if issue_list is None else issue_list
    today = now.astimezone(UK).date()
    out = []
    p = next((x for x in issue_list if choice and x["url"] == choice["url"]), None)
    if p:
        tr = _translated_issue(p, lang) if lang != "en" else None
        label = {"override": w["override"], "archive": w["archive"]}.get(choice["kind"], w["editorial"])
        d = datetime.date.fromisoformat(p["date"])
        # card text in search-index.json is HTML already (entities allowed), written out as it stands
        # a translated page's words are read from its HTML, so their entities are undone before they are escaped again
        title = esc(html.unescape(tr["title"])) if tr else (p["card"].get("title") or p["title"])
        deck = esc(html.unescape(tr["deck"])) if tr else p["card"].get("deck", "")
        url, img = esc(p["url"]), p["card"].get("img", "")
        out.append(
            '      <article class="ft ft-ed lead lead--editorial" aria-labelledby="lead-h">\n'
            + (f'        <a class="ft-pic" href="{url}" tabindex="-1" aria-hidden="true"><img src="{esc(img)}" alt="" width="1200" height="675" decoding="async"></a>\n' if img else "")
            + f'        <p class="ft-k"><b>{label}</b> <i aria-hidden="true">·</i> <span>{esc(p["ref"])}</span> <i aria-hidden="true">·</i> '
            f'<time datetime="{p["date"]}">{esc(day(d, lang))}</time></p>\n'
            f'        <h2 class="ft-h lead-h" id="lead-h"><a href="{url}">{title}</a></h2>\n'
            + (f'        <p class="ft-d">{deck}</p>\n' if deck else "")
            + f'        <a class="btn-tone lead-go" href="{url}" aria-describedby="lead-h"><span class="face">{w["read_editorial"]}</span></a>\n'
            "      </article>\n"
        )
    out.append(_news_tile(stories, lang, now, edition))
    pages = _pages() if pages is None else pages
    c = pick_case(cases(pages), today)
    if c:
        out.append(_plain_tile("case", c, lang, w["f_case"], w["f_case_go"], _picture(c["url"], ("cover.webp", "tile.webp"))))
    f = (films(pages) or [None])[0]
    if f:
        fresh = False
        try:
            fresh = (today - datetime.date.fromisoformat(f["date"])).days <= FILM_NEW_DAYS
        except ValueError:
            pass
        out.append(_plain_tile("film", f, lang, w["f_film_new"] if fresh else w["f_film"], w["f_film_go"],
                               _picture(f["url"], ("thumb.webp", "poster.webp")), play=True))
    body = "".join(x for x in out if x)
    if not body:
        return ""
    return f'<div class="front" aria-label="{esc(w["f_today"])}" role="group">\n{body}    </div>'


def front_more(stories, lang, now):
    """Under the front page: only the returning reader's line. The closed "More news" list went on 29 Dec 2026,
    because the Daily News tile now carries the day's headlines."""
    return back_block(stories, lang, now).rstrip()


BACK_MAX = 6000   # bytes of story times the home page may carry; past that the line is left out and the plain link stays

# Reads the reader's own "Remember my place" time (set only on /news/, only if they pressed the key) and counts the
# stories published or updated since. It never writes that time: only a visit to /news/ moves it on.
BACK_JS = (
    "(function(){var p=document.getElementById('brk-back');if(!p)return;var K='ais_news_last_visit',"
    "go=p.querySelector('.bb-go'),n=p.querySelector('.bb-n'),alt=p.querySelector('.bb-alt'),x=p.querySelector('.bb-x');"
    "function draw(){var v=null;try{v=localStorage.getItem(K)}catch(e){}var last=Date.parse(v||'');"
    "if(isNaN(last)){p.hidden=true;return}var c=0;p.getAttribute('data-t').split(' ').forEach(function(s){"
    "var a=s.split(',');if(a[0]*1000>last||(a[1]||a[0])*1000>last)c++});"
    "n.textContent=c===1?p.getAttribute('data-one'):p.getAttribute('data-many').replace('{n}',c);"
    "go.hidden=!c;alt.hidden=!!c;p.hidden=false}"
    "draw();x.addEventListener('click',function(){try{localStorage.removeItem(K)}catch(e){}draw()});"
    "addEventListener('pageshow',function(e){if(e.persisted)draw()});addEventListener('storage',draw);"
    "document.addEventListener('visibilitychange',function(){if(!document.hidden)draw()})})();"
)


def back_block(stories, lang, now, issue_list=None):
    """The returning reader's line: hidden unless this browser holds the reader's own "Remember my place" time.
    Carries the publication and last-change time of EVERY published story (not the eight in the menu), in seconds,
    so the count matches the marks on /news/. Left out altogether when that list would be too heavy."""
    w = WORDS.get(lang, WORDS["en"])
    live = [s for s in stories if s["published"] <= now and s.get("status") != "withdrawn"]
    if not live:
        return ""
    times = []
    for s in live:
        pub = int(s["published"].timestamp())
        up = s.get("updated")
        at = int(up.timestamp()) if up else pub
        times.append(str(pub) if at == pub else f"{pub},{at}")
    data = " ".join(times)
    if len(data) > BACK_MAX:
        return ""
    issue_list = issues() if issue_list is None else issue_list
    ed = ""
    if issue_list:
        p = issue_list[0]
        d = day(datetime.date.fromisoformat(p["date"]), lang).rsplit(" ", 1)[0]
        ed = f' <a href="{esc(p["url"])}">{esc(w["back_ed"].format(d=d))}</a> <span aria-hidden="true">&middot;</span>'
    return (
        f'<p class="brk-back" id="brk-back" hidden data-t="{data}" data-one="{esc(w["back_one"])}" data-many="{esc(w["back_many"])}">\n'
        '      <a class="bb-go" href="/news/"><i aria-hidden="true"></i><span class="bb-n"></span> <span aria-hidden="true">&rarr;</span></a>\n'
        f'      <span class="bb-alt" hidden><span>{esc(w["back_none"])}</span>{ed} <a href="/articles/">{esc(w["back_arc"])}</a></span>\n'
        f'      <button type="button" class="bb-x" title="{esc(w["back_why"])}">{esc(w["back_forget"])}</button>\n'
        f"    </p>\n    <script>{BACK_JS}</script>\n    "
    )


def six(issue_list, exclude, cfg):
    """The six editorial links: the newest issues that are not the lead or its pair; a reviewed pick takes third place."""
    out = [p for p in issue_list if p["url"] not in exclude][:6]
    pick = next((p for p in issue_list if p["url"] == cfg.get("pick")), None)
    if pick and pick["url"] not in exclude:
        rest = [p for p in out if p["url"] != pick["url"]]
        out = (rest[:2] + [pick] + rest[2:])[:6]
    return out


def _card(i, p):
    """One illustrated card, exactly as the archive's records describe it (text in a card block is HTML already)."""
    c = p["card"]
    extra = (f' data-spotlight="{c["pick"]}"' if c.get("pick") else "") + (" data-start" if c.get("start") else "")
    lazy = "" if i < 4 else 'loading="lazy" '
    when = day(datetime.date.fromisoformat(p["date"]), "en")
    return (
        f'    <a class="card" data-topic="{c["topic"]}" data-type="{c["kind"]}" data-issue="{p["ref"].replace("Issue ", "")}"'
        f' data-mins="{c["mins"]}"{extra} href="{p["url"]}">\n'
        f'      <div class="card-image">\n        <img {lazy}src="{c["img"]}" alt="{c["alt"]}" />\n      </div>\n'
        f'      <div class="card-body">\n        <div class="card-meta">\n'
        f'          <span>{p["ref"]}</span>\n          <span class="dot"></span>\n'
        f'          <span>{c["label"]}</span>\n          <span class="dot"></span>\n'
        f'          <span class="muted">{c["mins"]} min read &middot; {when}</span>\n'
        f'        </div>\n        <h3 class="card-title">{c.get("title") or p["title"]}</h3>\n'
        f'        <p class="card-deck">{c["deck"]}</p>\n        <span class="card-cta">Read</span>\n'
        f'      </div>\n    </a>'
    )


def grid(exclude=None, cfg=None, issue_list=None, only=None):
    """What goes inside #editorial-grid on home: three illustrated cards, three compact links, the archive count.
    English; its words are ordinary translation units (i18n/<lang>/_home-cards.json keeps every issue's, so a
    link that moves into view is already translated). only: build every issue's markup, for that catalogue."""
    cfg = cfg or config()
    issue_list = issues() if issue_list is None else issue_list
    if exclude is None:
        state = json.load(open(STATE, encoding="utf-8")) if os.path.exists(STATE) else {}
        exclude = set(state.get("exclude") or [])
    chosen = issue_list if only == "all" else six(issue_list, exclude, cfg)
    # home shows compact links only since 29 Dec 2026 (the newest issue has the front page's first tile)
    top, rest = (chosen, chosen) if only == "all" else ([], chosen[:HOME_LINKS])
    cards = "\n".join(_card(i, p) for i, p in enumerate(top))
    rows = "\n".join(
        # the same pieces of text as a card's meta line, so a translation already made for the card is reused
        f'      <li><a href="{p["url"]}" data-issue="{p["ref"].replace("Issue ", "")}"><span class="ed-more-k"><span>{p["ref"]}</span><i aria-hidden="true">&middot;</i>'
        f'<span>{p["card"]["mins"]} min read &middot; {day(datetime.date.fromisoformat(p["date"]), "en")}</span></span>'
        f'<span class="ed-more-t">{p["card"].get("title") or p["title"]}</span></a></li>'
        for p in rest
    )
    start = next((p for p in issue_list if p["card"].get("start")), None)
    # the count stands alone in its own element: the words beside it never change, so they stay translated
    foot = (f'<a href="/articles/"><b>{len(issue_list)}</b> <span>issues in the archive, by topic</span> '
            '<i aria-hidden="true">&rarr;</i></a>') if issue_list else ""
    if start:
        foot += f'<a class="ed-start" href="{start["url"]}"><b>Start here</b> <span>{start["card"].get("title") or start["title"]}</span></a>'
    return cards + (f'{chr(10) if cards else ""}    <ul class="ed-more">\n{rows}\n    </ul>' if rows else "") + (f'\n    <p class="ed-foot">{foot}</p>' if foot else "")


GRID = re.compile(r'(<section class="grid" id="editorial-grid">\n)([\s\S]*?)(\n  </section>)')


def place_grid(text, inner):
    m = GRID.search(text)
    return text[: m.start(2)] + inner + text[m.end(2):] if m else text


def wrap(name, body):
    return f"<!-- ais-home:{name}:start -->\n    {body}\n<!-- ais-home:{name}:end -->\n"


def place(text, blocks):
    """Put each block between its markers. A page without the markers is left alone."""
    for name in NAMES:
        text = re.sub(
            r"[ \t]*<!-- ais-home:%s:start -->[\s\S]*?<!-- ais-home:%s:end -->\n?" % (name, name),
            lambda m: wrap(name, blocks.get(name, "")), text, count=1,
        )
    return text


def hold(text):
    return REGION.sub(lambda m: HOLD % m.group(1) + "\n", text)


def unhold(text, lang):
    if "<!-- ais-home:" not in text:
        return text
    state = json.load(open(STATE, encoding="utf-8")) if os.path.exists(STATE) else {}
    blocks = (state.get("blocks") or {}).get(lang) or {}
    return re.sub(r"<!-- ais-home:(\w+) -->\n?", lambda m: wrap(m.group(1), blocks.get(m.group(1), "")), text)


def save(choice, blocks):
    """data/home-lead.json: what leads, what the six must leave out, and each language's blocks."""
    exclude = [choice["url"]] if choice else []
    if choice and choice.get("pair"):
        exclude.append(choice["pair"])
    state = {
        "note": "Written by scripts/home.py on every news build. Do not edit: change content/home.json or the stories.",
        "lead": {k: choice[k] for k in ("kind", "url", "updated")} if choice else None,
        "exclude": exclude,
        "blocks": blocks,
    }
    text = json.dumps(state, indent=1, ensure_ascii=False) + "\n"
    old = open(STATE, encoding="utf-8").read() if os.path.exists(STATE) else ""
    if text != old:
        os.makedirs(os.path.dirname(STATE), exist_ok=True)
        open(STATE, "w", encoding="utf-8").write(text)
    return text != old
