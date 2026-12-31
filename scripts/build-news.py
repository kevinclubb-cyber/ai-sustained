#!/usr/bin/env python3
"""Build the Breaking news section from content/news/*.md.

    python3 scripts/build-news.py

One Markdown file per story (front matter + 2 to 4 short paragraphs). The
script never rewrites a fact: the pages show what is in the file and nothing
else. It is safe to run repeatedly. It writes:

  - news/index.html              the Breaking index, newest first
  - news/<slug>/index.html       one page per story
  - news/<slug>/og.jpg           1200x630 share image (needs Pillow)
  - news/<slug>/<media>          audio and image files copied from content/news/media/
  - news/daily/<date>/index.html the automated daily edition, one page per file in content/news/daily/
  - news/feed.xml                RSS feed of the stories and the daily editions
  - news-sitemap.xml             Google News sitemap, last 48 hours
  - sitemap.xml                  adds or refreshes the /news/ entries
  - <lang>/news/...              the same pages in another language, for stories with a file in content/news/<lang>/
  - llms.txt                     the "Breaking news" section
  - search-index.json            one "Breaking" entry per story

Optional extras that give a reader more than the LinkedIn post: facts, why,
explain, next, timeline, audio, image, and one drawn figure (counters, tally,
range, board or quote). See the "Breaking news" section of CLAUDE.md.

Needs PyYAML. Pillow is optional: without it the share image falls back to
the site card. The CTA block and LinkedIn address are in
scripts/news/config.json.
"""
import array
import datetime
import html
import json
import os
import re
import shutil
import subprocess
import sys
from urllib.parse import quote
from zoneinfo import ZoneInfo

import yaml

HOST = "https://ai-sustained.com"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
SRC = "content/news"
MEDIA = os.path.join(SRC, "media")
OUT = "news"
HERE = os.path.join("scripts", "news")
UK = ZoneInfo("Europe/London")
UTC = datetime.timezone.utc
STATUS = {"developing": "Developing", "updated": "Updated", "settled": "Settled"}
TONES = ["sky", "butter", "mint", "lilac", "peach"]
PATS = ["dots", "rings", "stripes", "grid"]
TILES = "NEWS"   # the section's name in letter tiles (Kevin, 29 Dec 2026: the section is News, no longer Breaking)
FLUIDS = ["threads", "caustics", "contours", "silk"]   # the moving patterns in scripts/news/fluid.js
SECONDS = {"second": 1, "minute": 60, "hour": 3600, "day": 86400, "week": 604800, "year": 31536000}
# Other languages (scripts/i18n.py, i18n/languages.json). LANG is the one being built: None is English.
# A language gets its own pages under <lang>/news/ once content/news/<lang>/ holds translated story files.
LANG = None
REL = None   # connected pieces (scripts/relations.py), set in main()
HOME_LANG = {}   # per language: a function that builds the home lead from that language's stories (set in build_language)
# Front matter that a translation never changes, at any depth: links, dates, numbers, file names and switches.
FIXED = {"slug", "published", "updated", "status", "single_source", "uk", "tone", "pattern", "image", "audio",
         "more", "related", "draft", "url", "at", "amount", "per", "prefix", "decimals", "n", "low", "high", "value", "poster", "story"}

with open(os.path.join(HERE, "config.json"), encoding="utf-8") as f:
    CFG = json.load(f)
CFG.setdefault("impact_label", "What it means")
CFG.setdefault("cta_feed_text", "Prefer a feed reader?")
CFG.setdefault("cta_feed_label", "Add the news feed")
CFG.setdefault("filter_none", "Nothing more on this topic yet.")
CFG["filter"] = {**{
    "key": "Topics", "heading": "Filter by topic", "all": "All topics",
    "count_one": "1 story", "count_many": "{n} stories", "clear": "Show all",
}, **(CFG.get("filter") or {})}
CFG["since"] = {**{
    "remember": "Remember my place", "forget": "Forget my place",
    "remember_hint": "Keeps the time of this visit in this browser, so stories that are new next time get marked. Nothing is sent anywhere.",
    "saved": "Done. Next time, stories that are new get marked. The time of this visit is kept in this browser only.",
    "forgotten": "Forgotten. Nothing is kept now.",
    "blocked": "This browser is not letting the page keep anything, so it cannot remember your place.",
    "new_tag": "New", "update_tag": "New update",
    "count_one": "1 new since last visit", "count_many": "{n} new since last visit", "count_none": "You're up to date",
    "line": "Your last visit",
}, **(CFG.get("since") or {})}
CFG["pass"] = {**{
    "tag": "Free pass", "stub_big": "Free", "stub_small": "Reader's pass", "stub_tiny": "Admit one",
    "heading": "The long read behind the headlines, sent to you.",
    "text": "An email when a new editorial or case study is published.",
    "perks": ["Free to join", "Sent when a piece is published", "Leave any time"],
    "label": "Your email address", "placeholder": "you@example.com", "button": "Get my pass",
    "small": "By signing up you agree to receive AI Sustained emails; unsubscribe any time.",
    "privacy": "Privacy note", "no": "No thanks",
    "nojs_label": "Sign up on the home page", "nojs_url": "/?src=news#subscribe",
    "bad": "That does not look like an email address.", "sending": "Sending…",
    "done": "Pass issued. Check your inbox to confirm.", "fail": "That did not go through. Please try again.",
    "source": "news",
}, **(CFG.get("pass") or {})}
CFG["play"] = {**{
    "kick": "Daily games",
    "text": "Got two minutes? Free daily games, no account needed.",
}, **(CFG.get("play") or {})}
# The automated daily edition (scripts/daily-edition.py writes the files, this script only shows them).
# Every word a reader sees about the automation is here, so the notice reads the same on every page.
CFG["edition"] = {**{
    "tag": "Automated write-up",
    "byline": "Automated write-up · AI Sustained",
    "day_tag": "The Daily News",
    "kick": "Today's edition",
    "name": "The Daily News",
    "rail_no": "No. {n}",
    "rail_time": "6 pm UK edition",
    "tagline": ": the day's AI news in one place at 6 pm",
    "step1": "50 sources watched",
    "step2": "Every headline scored",
    "step3": "Top five written by AI",
    "step4": "Nobody edits it",
    "steps_label": "How this edition is made",
    "sum_label": "Summary and links",
    "foot": "Automated and unedited.",
    "permalink": "This edition's own page",
    "rank": "Story {n} of {a}",
    "h1_prefix": "The Daily News: ",
    "h1": "The day's AI news, <em>in one place at\u00a06\u00a0pm.</em>",
    "standfirst": "An automated round-up of the AI stories that broke through the day. The five biggest are written up from the original reports, and five more are linked.",
    "standfirst_more": " Published at 6 pm UK time. For the long reads, see <a href=\"/articles/\">the editorials</a>.",
    "title": "The day's AI news in one place, daily at 6 pm | AI Sustained",
    "description": "An automated round-up of the day's AI news at 6 pm UK time: the five biggest stories written up by AI from the original reports, and five more as links.",
    "cta_heading": "The day's AI news, in one place at 6 pm UK time.",
    "cta_text": "The stories I pick out by hand go on LinkedIn. The longer reads live in the editorials.",
    "feed_desc": "The day's AI news from AI Sustained in one automated edition at 6 pm UK time: five stories written up from the original reports, five more as links.",
    "og_line": "in one place at 6 pm.",
    "og_top": "THE DAILY NEWS",
    "og_small": "FIVE STORIES WRITTEN UP · FIVE MORE LINKED · AUTOMATED",
    "notice": "This page is an automated daily round-up of the AI stories that broke through the day, not a live breaking news desk. A news watcher scans around 50 AI news sources every five minutes and scores each headline. At 6 pm UK time the five highest scoring stories are written up by AI from the original reports, and the next five are listed as links. Nobody edits it before it publishes. Every story links to its source.",
    "notice_error": "Spot an error?",
    "notice_tell": "Tell me",
    "notice_mail": "mailto:kevin@ai-sustained.com?subject=Daily%20edition%20correction",
    "notice_more": "How we use AI",
    "story_note": "Chosen by a news watcher and written by AI from the reports under Sources. Nobody edited it before it was published.",
    "story_kick": "The story, from the source reports",
    "page_h1": "AI news for {date}",
    "page_title": "The Daily News, {date}: the day's AI news | AI Sustained",
    "page_standfirst": "The five highest scoring AI stories from the 24 hours to 6 pm UK time, written up from the original reports.",
    "read": "Our write-up",
    "read_hand": "Read the story",
    "hand_by": "Breaking · written and checked by Kevin Clubb",
    "foot_hand": "Story 1 was written and checked by Kevin Clubb. The rest of this edition is automated and unedited.",
    "source": "Source",
    "more_label": "More from today",
    "more_note": "The next highest scoring stories. These are links to the original reports only: there is no write-up.",
    "earlier": "Earlier editions",
    "all": "Every story",
    "breaker": "From {date} this page is an automated daily edition. Stories below this line were chosen and checked by hand.",
    "feed_title": "The Daily News, {date}: the day's AI news",
    "llms": "Automated daily edition, published at 6 pm UK time: the five highest scoring AI stories written up by AI from the original reports, unedited, plus five more as links.",
}, **(CFG.get("edition") or {})}
with open(os.path.join(HERE, "hero-widths.json"), encoding="utf-8") as f:
    HERO_W = json.load(f)["widths"]
TAILS = set("gjpqyµýþÿ,;§¸Çç_¡/@\\¿()Q[]{}|¦")


# ------------------------------------------------------------------ helpers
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


def esc(text):
    return html.escape(str(text), quote=True)


def typo(text):
    """Curly quotes and apostrophes for display. Changes no words."""
    text = str(text)
    text = re.sub(r'(^|[\s(\[])"', "\\1\u201c", text)
    text = text.replace('"', "\u201d")
    text = re.sub(r"(^|[\s(\[\u201c])'", "\\1\u2018", text)
    return text.replace("'", "\u2019")


def show(text):
    return esc(typo(text))


def as_dt(value):
    """Front matter time to an aware UTC datetime. None if empty or unreadable."""
    if value in (None, ""):
        return None
    if isinstance(value, datetime.datetime):
        d = value
    elif isinstance(value, datetime.date):
        d = datetime.datetime(value.year, value.month, value.day, 12, 0)
    else:
        try:
            d = datetime.datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=UTC)
    return d.astimezone(UTC)


def iso(d):
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def uk_time(d):
    local = d.astimezone(UK)
    return f"{local.day} {local.strftime('%b %Y, %H:%M')} {local.tzname()}"


def uk_day(d):
    local = d.astimezone(UK)
    return f"{local.strftime('%A')} {local.day} {local.strftime('%B %Y')}"


def uk_short(d):
    local = d.astimezone(UK)
    return f"{local.day} {local.strftime('%b %Y')}"


def rfc822(d):
    return d.strftime("%a, %d %b %Y %H:%M:%S +0000")


def mmss(seconds):
    seconds = int(round(seconds or 0))
    return f"{seconds // 60}:{seconds % 60:02d}"


def spoken(seconds):
    seconds = int(round(seconds or 0))
    m, s = divmod(seconds, 60)
    return (f"{m} min {s:02d}" if s else f"{m} min") if m else f"{s} sec"


def inline(text):
    """Bold, italic and links inside a paragraph. Everything else is escaped."""
    out = show(text)
    out = re.sub(
        r"\[([^\]]+)\]\((https?://[^)\s]+|/[^)\s]*)\)",
        lambda m: f'<a href="{m.group(2)}"'
        + (' target="_blank" rel="noopener"' if m.group(2).startswith("http") else "")
        + f">{m.group(1)}</a>",
        out,
    )
    out = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", out)
    return re.sub(r"(?<![*\w])\*([^*]+)\*(?![*\w])", r"<em>\1</em>", out)


def body_html(md):
    """Paragraphs and bullet lists. Returns (html, plain text)."""
    blocks, plain = [], []
    for chunk in re.split(r"\n\s*\n", md.strip()):
        lines = [ln.rstrip() for ln in chunk.strip().splitlines() if ln.strip()]
        if not lines:
            continue
        if all(re.match(r"^\s*[-*\u2022]\s+", ln) for ln in lines):
            items = [re.sub(r"^\s*[-*\u2022]\s+", "", ln) for ln in lines]
            blocks.append('<ul class="scale cyc">\n' + "\n".join(f"  <li>{inline(i)}</li>" for i in items) + "\n</ul>")
            plain += items
        elif lines[0].startswith("## "):
            blocks.append(f"<h3>{inline(lines[0][3:])}</h3>")
            plain.append(lines[0][3:])
        else:
            para = " ".join(ln.strip() for ln in lines)
            blocks.append(f"<p>{inline(para)}</p>")
            plain.append(para)
    return "\n".join(blocks), typo(" ".join(plain))


def slugify(text):
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", str(text).lower())).strip("-")


def num_of(value, default=None):
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def trim(x):
    """83.0 -> 83, 0.5 -> 0.5"""
    return str(int(x)) if float(x).is_integer() else str(x)


# -------------------------------------------------------------------- media
def peaks(path, n=72):
    """Loudness outline of an audio file, for the player's waveform. Needs ffmpeg."""
    if not shutil.which("ffmpeg"):
        return None, None
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True
    ).stdout
    if len(raw) < 16000:
        return None, None
    a = array.array("h")
    a.frombytes(raw[: len(raw) // 2 * 2])
    if sys.byteorder != "little":
        a.byteswap()
    size = max(1, len(a) // n)
    vals = []
    for k in range(n):
        seg = a[k * size : (k + 1) * size : 8]
        vals.append((sum(x * x for x in seg) / max(1, len(seg))) ** 0.5)
    top = max(vals) or 1
    return round(len(a) / 8000, 2), [round((v / top) ** 0.7, 3) for v in vals]


def audio_for(value):
    """A story's audio: a file in content/news/media/, with an optional .json beside it
    (title, voice, chapters, captions). The waveform outline is worked out once and kept there."""
    name = str(value or "").strip()
    path = os.path.join(MEDIA, name)
    if not name or not os.path.isfile(path):
        if name:
            print(f"  audio file not found: {path}", file=sys.stderr)
        return None
    side_path = os.path.splitext(path)[0] + ".json"
    side = {}
    if os.path.exists(side_path):
        try:
            side = json.loads(read(side_path)) or {}
        except ValueError as e:
            print(f"  {side_path} does not parse ({e})", file=sys.stderr)
    if not side.get("peaks"):
        dur, pk = peaks(path)
        if pk:
            side["dur"], side["peaks"] = dur, pk
            write(side_path, json.dumps(side, indent=1, ensure_ascii=False) + "\n")
    chapters = [
        {"at": num_of(c.get("at"), 0.0), "label": str(c.get("label")).strip(), "section": str(c.get("section") or "").strip().lower()}
        for c in side.get("chapters") or []
        if isinstance(c, dict) and c.get("label")
    ]
    cover = str(side.get("cover") or "").strip()
    if cover and not os.path.isfile(os.path.join(MEDIA, cover)):
        print(f"  cover image not found: {os.path.join(MEDIA, cover)}", file=sys.stderr)
        cover = ""
    captions = [
        {"at": num_of(c.get("at"), 0.0), "text": str(c.get("text")).strip()}
        for c in side.get("captions") or []
        if isinstance(c, dict) and c.get("text")
    ]
    return {
        "file": name,
        "dur": num_of(side.get("dur"), 0.0),
        "peaks": side.get("peaks") or [],
        "title": str(side.get("title") or "Listen to this story").strip(),
        "voice": str(side.get("voice") or "").strip(),
        "chapters": chapters,
        "captions": captions,
        "cover": cover,
    }


def copy_media(name, slug):
    src, dst = os.path.join(MEDIA, name), os.path.join(OUT, slug, name)
    if not os.path.isfile(src):
        return False
    with open(src, "rb") as f:
        data = f.read()
    if os.path.exists(dst):
        with open(dst, "rb") as f:
            if f.read() == data:
                return False
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "wb") as f:
        f.write(data)
    return True


# ------------------------------------------------------------------- stories
def lay(en, tr):
    """A translation laid over the English: words only. A text replaces a text, a list is taken item by item
    when it is the same length (if not, the English list stays), and the keys in FIXED keep their English value."""
    if isinstance(en, dict) and isinstance(tr, dict):
        return {k: (lay(v, tr[k]) if k in tr and k not in FIXED else v) for k, v in en.items()}
    if isinstance(en, list) and isinstance(tr, list):
        return [lay(a, b) for a, b in zip(en, tr)] if len(en) == len(tr) else en
    if isinstance(en, str) and isinstance(tr, str) and tr.strip():
        return tr
    return en


def translation(name):
    """A story's translated front matter and body for the language being built: content/news/<lang>/<same file name>.
    It carries only the words (title, deck, facts and so on, in the same order as the English). None if there is none."""
    path = os.path.join(SRC, LANG, name)
    if not os.path.isfile(path):
        return None
    m = re.match(r"^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$", read(path))
    try:
        fm = yaml.safe_load(m.group(1)) if m else None
    except yaml.YAMLError as e:
        print(f"  {path}: front matter does not parse ({e})", file=sys.stderr)
        return None
    return (fm, m.group(2)) if isinstance(fm, dict) else None


def timelines():
    """Shared running timelines in content/news/_timelines.yml, keyed by name."""
    path = os.path.join(SRC, "_timelines.yml")
    if not os.path.exists(path):
        return {}
    try:
        return yaml.safe_load(read(path)) or {}
    except yaml.YAMLError as e:
        print(f"  _timelines.yml does not parse ({e})", file=sys.stderr)
        return {}


def timeline_for(value):
    """A story's timeline: a name from _timelines.yml, or its own list."""
    if isinstance(value, str) and value.strip():
        value = TIMELINES.get(value.strip()) or {}
    title = "The story so far"
    if isinstance(value, dict):
        title = str(value.get("title") or title)
        value = value.get("events")
    events = [
        {"date": str(e.get("date")).strip(), "text": str(e.get("text")).strip(), "story": str(e.get("story") or "").strip()}
        for e in value or []
        if isinstance(e, dict) and e.get("date") and e.get("text")
    ]
    return {"title": title, "events": events} if events else None


TIMELINES = timelines()


def strs(value):
    return [str(x).strip() for x in value or [] if str(x).strip()]


def figure_for(fm):
    """At most one drawn figure per story, built from numbers the story already states."""
    c = fm.get("counters")
    if isinstance(c, dict):
        lanes = []
        for ln in c.get("lanes") or []:
            amount, per = num_of((ln or {}).get("amount")), SECONDS.get(str((ln or {}).get("per") or "").lower())
            if isinstance(ln, dict) and ln.get("label") and amount and per:
                lanes.append(
                    {
                        "label": str(ln["label"]).strip(),
                        "rate": amount / per,
                        "prefix": str(ln.get("prefix") or ""),
                        "dec": int(num_of(ln.get("decimals"), 2)),
                    }
                )
        if lanes:
            return {"kind": "counters", "title": str(c.get("title") or "Since you opened this page"), "lanes": lanes, "note": str(c.get("note") or "")}
    t = fm.get("tally")
    if isinstance(t, dict):
        parts = [
            {"n": int(num_of(p.get("n"), 0)), "label": str(p.get("label")).strip()}
            for p in t.get("parts") or []
            if isinstance(p, dict) and p.get("label") and num_of(p.get("n"), 0) > 0
        ][:2]
        if parts and sum(p["n"] for p in parts) <= 600:
            return {"kind": "tally", "title": str(t.get("title") or "Drawn to scale"), "parts": parts, "note": str(t.get("note") or "")}
    r = fm.get("range")
    if isinstance(r, dict):
        low, high, value = num_of(r.get("low")), num_of(r.get("high")), num_of(r.get("value"))
        if None not in (low, high, value) and high > low:
            return {
                "kind": "range", "title": str(r.get("title") or "Where it landed"), "low": low, "high": high, "value": value,
                "prefix": str(r.get("prefix") or ""), "range_label": str(r.get("range_label") or "Range"),
                "value_label": str(r.get("value_label") or ""), "note": str(r.get("note") or ""),
            }
    b = fm.get("board")
    if isinstance(b, dict) and (strs(b.get("down")) or strs(b.get("up"))):
        return {
            "kind": "board", "title": str(b.get("title") or "Status board"), "down": strs(b.get("down")), "up": strs(b.get("up")),
            "down_label": str(b.get("down_label") or "Down"), "up_label": str(b.get("up_label") or "Running"), "note": str(b.get("note") or ""),
        }
    q = fm.get("quote")
    if isinstance(q, dict) and q.get("text"):
        return {"kind": "quote", "title": str(q.get("title") or "In their words"), "text": str(q["text"]).strip(), "by": str(q.get("by") or "").strip(), "context": str(q.get("context") or "").strip()}
    return None


def load():
    stories = []
    if not os.path.isdir(SRC):
        return stories
    for name in sorted(os.listdir(SRC)):
        if not name.endswith(".md") or name.startswith("_"):
            continue
        raw = read(os.path.join(SRC, name))
        m = re.match(r"^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$", raw)
        if not m:
            print(f"  skipped {name}: no front matter", file=sys.stderr)
            continue
        try:
            fm = yaml.safe_load(m.group(1)) or {}
        except yaml.YAMLError as e:
            print(f"  skipped {name}: front matter does not parse ({e})", file=sys.stderr)
            continue
        text, tr = m.group(2), translation(name) if LANG else None
        if tr:
            # the English file decides what the story is (dates, status, links, files); the translation supplies the words
            for a, b in ((fm.get(k), tr[0].get(k)) for k in ("facts", "next", "sources", "explain", "updates")):
                if isinstance(a, list) and isinstance(b, list) and len(a) != len(b):
                    print(f"  note: {SRC}/{LANG}/{name}: a list is not the same length as the English one, so the English list is shown", file=sys.stderr)
            fm, text = lay(fm, tr[0]), tr[1] if tr[1].strip() else text
        title = str(fm.get("title") or "").strip()
        if not title or fm.get("draft"):
            if not title:
                print(f"  skipped {name}: no title", file=sys.stderr)
            continue
        dated = re.match(r"(\d{4}-\d{2}-\d{2})-(.+)\.md$", name)
        published = as_dt(fm.get("published")) or as_dt(dated.group(1) if dated else None)
        if not published:
            print(f"  skipped {name}: no published time", file=sys.stderr)
            continue
        updates = []
        for u in fm.get("updates") or []:
            if isinstance(u, dict) and u.get("text") and as_dt(u.get("at")):
                updates.append({"at": as_dt(u["at"]), "text": str(u["text"]).strip()})
        updates.sort(key=lambda u: u["at"], reverse=True)
        updated = as_dt(fm.get("updated")) or (updates[0]["at"] if updates else None)
        sources = [
            {"name": str(s.get("name") or s.get("url")).strip(), "url": str(s.get("url")).strip()}
            for s in fm.get("sources") or []
            if isinstance(s, dict) and s.get("url")
        ]
        status = str(fm.get("status") or "developing").strip().lower()
        html_body, plain = body_html(text)
        slug = slugify(fm.get("slug") or (dated.group(2) if dated else title))
        deck = str(fm.get("deck") or "").strip()
        tone = str(fm.get("tone") or "").strip().lower()
        fluid = str(fm.get("pattern") or "").strip().lower()
        image = str(fm.get("image") or "").strip()
        if image and not os.path.isfile(os.path.join(MEDIA, image)):
            print(f"  image file not found: {os.path.join(MEDIA, image)}", file=sys.stderr)
            image = ""
        film = fm.get("film") if isinstance(fm.get("film"), dict) else {}
        film = {k: str(film.get(k) or "").strip() for k in ("url", "title", "text", "poster", "length")}
        if film["url"] and not os.path.isfile(os.path.join(film["url"].strip("/"), "index.html")):
            print(f"  note: {name}: film page not found: {film['url']}", file=sys.stderr)
            film["url"] = ""
        if film["poster"] and not os.path.isfile(film["poster"].lstrip("/")):
            print(f"  note: {name}: film poster not found: {film['poster']}", file=sys.stderr)
            film["poster"] = ""
        hero = str(fm.get("hero") or "").strip()
        impact = str(fm.get("impact") or "").strip()
        if not impact:
            print(f"  note: {name}: no impact line, so its card has no \"{CFG['impact_label']}\" line. Add impact: in the front matter.", file=sys.stderr)
        seo_len, desc_len = len(str(fm.get("seo_title") or title).strip()), len(str(fm.get("description") or deck or title).strip())
        if seo_len > TITLE_MAX:
            print(f"  note: {name}: seo_title is {seo_len} characters and a search result cuts it at about {TITLE_MAX}. Shorten seo_title: in the front matter.", file=sys.stderr)
        if desc_len > DESC_MAX:
            print(f"  note: {name}: description is {desc_len} characters and a search result cuts it at about {DESC_MAX - 5}. Shorten description: in the front matter.", file=sys.stderr)
        if hero and hero_em(hero) > 7:
            print(f'  note: {name}: hero "{hero}" is long, so it will be drawn small. One short word or a number works best.', file=sys.stderr)
        stories.append(
            {
                "file": name,
                "translated": bool(tr),
                "title": title,
                "slug": slug,
                "url": f"/news/{slug}/",
                "published": published,
                "updated": updated if updated and updated > published else None,
                "hero": hero,
                "hero_label": str(fm.get("hero_label") or "").strip(),
                "deck": deck,
                "description": str(fm.get("description") or deck or title).strip(),
                "seo_title": str(fm.get("seo_title") or title).strip(),
                # the short headline shown on the page (the daily edition writes one); the full title stays for search, the feed and shares
                "headline": str(fm.get("headline") or title).strip(),
                "status": status if status in STATUS else "developing",
                "single_source": bool(fm.get("single_source")),
                "topic": str(fm.get("topic") or "").strip(),
                "impact": impact,
                "uk": bool(fm.get("uk")),
                "automated": bool(fm.get("automated")),
                "top": bool(fm.get("top")) and not fm.get("automated"),
                "facts": strs(fm.get("facts")),
                "sources": sources,
                "updates": updates,
                "related": str(fm.get("related") or "").strip(),
                "first_reported": str(fm.get("first_reported") or "").strip(),
                "card_deck": str(fm.get("card_deck") or "").strip(),
                "more": strs(fm.get("more")),
                "film": film if film["url"] and film["title"] else None,
                "video": fm.get("video"),
                "why": str(fm.get("why") or "").strip(),
                "next": strs(fm.get("next")),
                "explain": [
                    {"term": str(x.get("term")).strip(), "meaning": str(x.get("meaning")).strip()}
                    for x in fm.get("explain") or []
                    if isinstance(x, dict) and x.get("term") and x.get("meaning")
                ],
                "timeline": timeline_for(fm.get("timeline")),
                "figure": figure_for(fm),
                "audio": audio_for(fm.get("audio")),
                "image": image,
                "image_alt": str(fm.get("image_alt") or "").strip(),
                "image_caption": str(fm.get("image_caption") or "").strip(),
                "tone": tone if tone in TONES else "",
                "pat": "",
                "fx": fluid if fluid in FLUIDS else "",
                "body": html_body,
                "plain": plain,
            }
        )
        words = tr[0].get("audio_words") if tr else None
        if isinstance(words, dict) and stories[-1]["audio"]:
            # the recording stays as it is; its title, the voice line and the names of its parts can be translated (audio_words:)
            a, labels = stories[-1]["audio"], strs(words.get("chapters"))
            a["title"] = str(words.get("title") or a["title"]).strip()
            a["voice"] = str(words.get("voice") or a["voice"]).strip()
            if len(labels) == len(a["chapters"]):
                for c, label in zip(a["chapters"], labels):
                    c["label"] = label
    stories.sort(key=lambda s: s["published"], reverse=True)
    for n, s in enumerate(reversed(stories), 1):
        # Colour and pattern follow the story's place in publish order (oldest is 1), so neighbours never match.
        s["tone"] = s["tone"] or TONES[n % len(TONES)]
        s["pat"] = PATS[n % len(PATS)]
        s["fx"] = s["fx"] or FLUIDS[n % len(FLUIDS)]
        s["seed"] = n
        s["read"] = max(1, round(len(s["plain"].split()) / 200))
    return stories


# ---------------------------------------------------------------- page shell
def site_head():
    """Consent, analytics guard, Tag Manager and GA4, copied from a live page so
    the news pages always carry the same block as the rest of the site."""
    page = read("ai-disclosure/index.html")
    start = page.index("<meta charset")
    start = page.index(">", start) + 1
    end = page.index('<meta name="viewport"')
    return page[start:end].strip("\n")


FONTS = (
    '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
    '<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,900;1,9..144,500'
    "&family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;600"
    '&display=swap" rel="stylesheet">'
)

CSS = read(os.path.join(HERE, "news.css"))
JS = read(os.path.join(HERE, "news.js"))
FLUID = read(os.path.join(HERE, "fluid.js"))
SKYLINE = read(os.path.join(HERE, "skyline.svg")).strip()   # the faint San Francisco skyline in the index hero
SCRIPTS = f"\n<script>\n{FLUID}</script>\n<script>\n{JS}</script>\n</body>\n</html>\n"

NAV = """<a class="skip" href="#main">Skip to the story</a>
<div class="bg" aria-hidden="true"><i></i><i></i><i></i><b></b></div>
<div id="prog" aria-hidden="true"></div>
<nav class="nav" aria-label="Site">
  <div class="nav-in">
    <a href="/" class="nav-brand">
      <img class="mark" src="/learn/logo_mark_white.png" alt="AI Sustained" width="44" height="44">
      <img class="word" src="/learn/wordmark_white.png" alt="AI Sustained. AI that survives Monday morning." width="196" height="44">
    </a>
    <div class="nav-links">
{links}
    </div>
  </div>
</nav>"""

FOOTER = """<footer class="foot">
  <div class="foot-in">
    <div class="ais-fl"><a href="/">ai-sustained.com</a> · <a href="/news/">News</a> · <a href="/articles/">Editorial</a> · <a href="/news/feed.xml">News feed</a> · <a href="/ai-disclosure/">How we use AI</a> · <a href="/privacy/">Privacy</a> · <a href="#" data-ais-reopen>Cookie choices</a></div><div class="ais-fc">AI Sustained · News · {year}</div>
  </div>
</footer>"""

def site_nav(url):
    """The header, with its links and compact menu from scripts/nav.py (one definition for the whole site)."""
    path = os.path.join("scripts", "nav.py")
    import importlib.util
    spec = importlib.util.spec_from_file_location("ais_nav", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    lang = LANG or "en"
    rows = ["      " + mod.menu(url, lang, "slim")] + ["      " + a for a in mod.links(url, lang, "news")]
    return NAV.format(links="\n".join(rows))


def tiles(cls="", chime=False):
    """The letter tiles that spell the section's name (NEWS since 29 Dec 2026; BREAKING before). With chime=True (the index hero) each letter is a holder with a face inside,
    and scripts/news/news.js turns the first letter into a button that plays the chime. With no script they stay decoration."""
    tones = ["butter", "mint", "lilac", "peach", "sky", "butter", "mint", "lilac"]
    letters = list(enumerate(zip(TILES, tones)))
    if chime:
        spans = "".join(f'<span class="tkey t-{t}" style="--i:{i}"><span class="tile">{c}</span></span>' for i, (c, t) in letters)
        return f'<span class="tiles{" " + cls if cls else ""}" data-chime aria-hidden="true">{spans}</span>'
    spans = "".join(f'<span class="tile t-{t}" style="--i:{i}">{c}</span>' for i, (c, t) in letters)
    return f'<span class="tiles{" " + cls if cls else ""}" aria-hidden="true">{spans}</span>'


MOTION_KEY = '<button type="button" class="motion" data-motion hidden aria-label="Pause motion" title="Pause motion"><i aria-hidden="true"></i></button>'


def kick(ident, label, right=""):
    return f'<div class="sec-h"><h2 class="kick" id="{ident}"><i></i>{show(label)}</h2>{right}</div>'


def cta_block():
    """The one shared call to action. Change it here or in scripts/news/config.json."""
    return f"""<section class="panel tone t-mint cta" aria-labelledby="cta-h" data-rv data-fx="threads" data-fx-seed="9">
  <i class="pat pat-dots" aria-hidden="true"></i><i class="pat bl pat-rings" aria-hidden="true"></i>
  <h2 id="cta-h">{show((CFG['edition'] if EDITIONS else CFG)['cta_heading'])}</h2>
  <p>{show((CFG['edition'] if EDITIONS else CFG)['cta_text'])}</p>
  <div class="cta-row">
    <a class="b3d" href="{esc(CFG['linkedin_url'])}" target="_blank" rel="noopener" data-cta="linkedin">{show(CFG['cta_primary_label'])}</a>
    <a class="b3d dk" href="{esc(CFG['cta_secondary_url'])}" data-cta="editorials">{show(CFG['cta_secondary_label'])}</a>
  </div>
  <p class="cta-feed">{show(CFG['cta_feed_text'])} <a href="/news/feed.xml" type="application/rss+xml" data-cta="feed">{show(CFG['cta_feed_label'])}</a></p>
</section>"""


TICKET = '<svg viewBox="0 0 16 12" width="16" height="12" aria-hidden="true"><path d="M1 2.5A1.5 1.5 0 0 1 2.5 1h11A1.5 1.5 0 0 1 15 2.5V4a2 2 0 0 0 0 4v1.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 9.5V8a2 2 0 0 0 0-4Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 2.2v7.6" stroke="currentColor" stroke-width="1.5" stroke-dasharray="1.6 1.6"/></svg>'


def pass_tag(i=4):
    """The small label in the hero that points at the reader's pass (the email box) further down."""
    # the label hops (passHop in news.css) and, as it lands, drops into the moving pattern behind it (news.js calls
    # AISFluid.drop); the two <b> rings are the stand-in where there is no WebGL
    return (f'<span class="pass-hop"><span class="pass-splash" aria-hidden="true"><b></b><b></b></span>'
            f'<a class="tag pass-tag" href="#pass" data-pass-go style="--i:{i}">{TICKET}{show(CFG["pass"]["tag"])}</a></span>')


def pass_block():
    """The reader's pass: the one email sign-up on the Breaking pages (Kevin, 15 Dec 2026).

    A ticket, not a panel: a stub that says what it costs (nothing) and a short form. It posts to the same
    HubSpot form as the home page's subscribe box, marked with where it came from (pass.source in config.json).
    With scripts off the form is replaced by a link to the home page's box. Every word is in config.json.
    """
    P = CFG["pass"]
    perks = "".join(f"<li>{show(x)}</li>" for x in P["perks"])
    return f"""<aside class="pass t-butter" id="pass" aria-labelledby="pass-h" data-rv data-pass data-pass-source="{esc(P['source'])}" data-pass-bad="{esc(P['bad'])}" data-pass-sending="{esc(P['sending'])}" data-pass-done="{esc(P['done'])}" data-pass-fail="{esc(P['fail'])}">
  <div class="pass-in">
    <div class="pass-stub" aria-hidden="true"><span class="pass-big">{show(P['stub_big'])}</span><span class="pass-small">{show(P['stub_small'])}</span><span class="pass-tiny">{show(P['stub_tiny'])}</span></div>
    <div class="pass-main">
      <h2 id="pass-h">{show(P['heading'])}</h2>
      <p class="pass-p">{show(P['text'])}</p>
      <ul class="pass-perks">{perks}</ul>
      <form class="pass-form" data-pass-form novalidate>
        <label class="vh" for="pass-e">{show(P['label'])}</label>
        <input type="email" id="pass-e" name="email" placeholder="{esc(P['placeholder'])}" autocomplete="email" inputmode="email" required>
        <button type="submit" class="b3d">{show(P['button'])}</button>
      </form>
      <p class="pass-nojs"><a class="b3d" href="{esc(P['nojs_url'])}" data-cta="pass_home">{show(P['nojs_label'])}</a></p>
      <p class="pass-st" role="status" aria-live="polite" data-pass-status></p>
      <p class="pass-s">{show(P['small'])} <a href="/privacy/">{show(P['privacy'])}</a>. <button type="button" class="pass-x" data-pass-no>{show(P['no'])}</button></p>
    </div>
  </div>
</aside>"""


def live_games():
    """The live daily games, in their own order, read from the register in assets/daily.js (the one place that says
    which games are live). Nothing is listed here by hand, so a game switched on or off there follows on the next build."""
    path = os.path.join("assets", "daily.js")
    if not os.path.exists(path):
        return []
    rows = re.findall(r"\{\s*id:\s*'(\w+)',\s*name:\s*'([^']+)',\s*short:\s*'([^']+)',\s*url:\s*'([^']+)'[^}]*?live:\s*(true|false)", read(path))
    return [{"id": i, "name": n, "short": sh, "url": u} for i, n, sh, u, on in rows if on == "true"]


def play_block():
    """Daily games: one row of small keys at the foot of a Breaking page (24 Dec 2026).

    A reader who has finished a story is offered the games, which is where people stay longest. Its words are under
    `play` in config.json. The games are English only, so a translated page leaves the block out. Each key carries
    data-cta, so news.js already counts the clicks (select_content, news_cta, play_<game>)."""
    if LANG:
        return ""
    rows = live_games()
    if not rows:
        return ""
    tones = ["mint", "lilac", "sky", "butter", "peach"]
    w = key_width([g["short"] for g in rows])
    keys = "\n".join(
        f'      <a class="b3d sm wide {tones[i % len(tones)]}" href="{esc(g["url"])}" data-cta="play_{esc(g["id"])}">{show(g["short"])}</a>'
        for i, g in enumerate(rows)
    )
    return f"""<section class="play" aria-labelledby="play-h" data-rv>
    {kick("play-h", CFG["play"]["kick"])}
    <p class="play-p">{show(CFG["play"]["text"])}</p>
    <div class="play-grid" style="--w:{w}px">
{keys}
    </div>
  </section>"""


def status_tag(s):
    return f'<span class="tag s-{s["status"]}" style="--i:1"><i></i>{STATUS[s["status"]]}</span>'


def uk_tag(s, i=2):
    """A UK tag for stories that happen in the UK or land on UK readers first (uk: true)."""
    return f'<span class="tag uk" style="--i:{i}"><i></i>UK</span>' if s["uk"] else ""


def hero_em(text):
    """How wide the hero word is, in em, from the measured character widths.

    The page divides the room it has by this number, so the word always fits its
    box: card, lead card or story top, on any screen. It is set a touch wide on
    purpose (2% plus the tracking), because a word that is slightly small still
    reads and a word that is cut off does not.
    """
    text = typo(text)
    wide = sum(HERO_W.get(c, 1000) for c in text) / 1000 - 0.045 * len(text)
    return max(0.6, round((wide + 0.03) * 1.02 + 0.005, 2))


def num(s, count=False, i=0):
    if not s["hero"]:
        return ""
    size = "xs" if len(s["hero"]) > 9 else "s" if len(s["hero"]) > 5 else "l"
    tail = " num--tail" if TAILS & set(typo(s["hero"])) else ""  # letters that hang below the line need room above the label
    return f'<span class="num num--{size}{tail}"{" data-count" if count else ""} style="--i:{i};--em:{hero_em(s["hero"]):g}">{show(s["hero"])}</span>'


def image_for(s):
    path = os.path.join(OUT, s["slug"], "og.jpg")
    return f"{HOST}{s['url']}og.jpg" if os.path.exists(path) else f"{HOST}/og-card.png"


def tidy(page):
    """Drop the whitespace-only lines left where a story has no such section. The copied site head is not touched."""
    at = page.index("<main")
    end = page.index("\n<script>\n", at)
    return page[:at] + re.sub(r"\n[ \t]+(?=\n)", "", page[at:end]) + page[end:]


TITLE_MAX, DESC_MAX = 65, 165   # what a search result shows before it cuts the line off


def page_title(seo_title):
    """The <title> of a story: its seo_title with the site name after it when both fit in a search result,
    and the seo_title alone when they do not (20 Dec 2026). The site name is never what gets cut."""
    full = f"{seo_title} | AI Sustained"
    return full if len(html.unescape(full)) <= TITLE_MAX else seo_title


def head(title, desc, url, image, og_type, ld, extra="", author="Kevin Clubb"):
    return f"""<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="UTF-8">
{SITE_HEAD}
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<link rel="canonical" href="{HOST}{url}">
<meta name="author" content="{esc(author)}">
<meta name="theme-color" content="#1B4332">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="apple-touch-icon" sizes="180x180" href="/favicon-180.png">
<link rel="alternate" type="application/rss+xml" title="AI Sustained News" href="/news/feed.xml">
<meta property="og:site_name" content="AI Sustained">
<meta property="og:locale" content="en_GB">
<meta property="og:type" content="{og_type}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{HOST}{url}">
<meta property="og:image" content="{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="{image}">
{extra}<script>(function(e){{e.className+=' js';try{{if(localStorage.getItem('ais_motion')==='off')e.className+=' motion-off';if(localStorage.getItem('ais_news_last_visit'))e.className+=' news-back';var m=JSON.parse(localStorage.getItem('ais:mail')||'{{}}')||{{}};if(m['in']||(m.no&&Date.now()-m.no<2592e6))e.className+=' pass-off'}}catch(x){{}}}})(document.documentElement)</script>
{FONTS}
<style>
{CSS}</style>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-K3HFQT6S"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->
"""


PUBLISHER = {
    "@type": "Organization",
    "name": "AI Sustained",
    "url": HOST + "/",
    "logo": {"@type": "ImageObject", "url": HOST + "/ai_sustained_logo.png", "width": 714, "height": 714},
}
AUTHOR = {"@type": "Person", "name": "Kevin Clubb", "url": "https://kevinclubb.com/", "sameAs": [CFG["linkedin_url"]]}


# ------------------------------------------------------------ story sections
def stage(s):
    times = f'<time datetime="{iso(s["published"])}">Published {uk_time(s["published"])}</time>'
    if s["first_reported"]:
        # who broke the story and when, for a story first reported elsewhere (first_reported:, 12 Dec 2026)
        times += f'<span class="first">{show(s["first_reported"])}</span>'
    if s["updated"]:
        times += f'<time class="upd" datetime="{iso(s["updated"])}">Last updated {uk_time(s["updated"])}</time>'
    topic = ""
    if s["topic"] and s["topic"] in TOPIC_LINKS:
        # the index's topic menu has this topic, so the label opens the list already filtered (/news/#topic=slug)
        topic = f'<a class="tag tag-link" style="--i:3" href="/news/#topic={slugify(s["topic"])}"><i></i>{show(s["topic"])}</a>'
    elif s["topic"]:
        topic = f'<span class="tag" style="--i:3"><i></i>{show(s["topic"])}</span>'
    label = f'<p class="num-label">{show(s["hero_label"])}</p>' if s["hero_label"] else ""
    numwrap = f'<div class="numwrap"><i class="burst" aria-hidden="true"></i>{num(s, count=True)}{label}</div>' if s["hero"] else ""
    deck = f'<p class="deck">{show(s["deck"])}</p>' if s["deck"] else ""
    cls = "splash" + ("" if s["hero"] else " plain")
    bits = [b for b in [s["topic"], ": ".join(x for x in [s["hero"], s["hero_label"]] if x), uk_short(s["published"]), STATUS[s["status"]], s["seo_title"]] if b]
    run = "".join(f"<span>{show(b)}</span>" for b in bits)
    # one run is about 72px an item plus 8px a letter; two runs pass per loop, so this keeps every tape near 62px a second
    secs = max(20, round((72 * len(bits) + 8 * sum(len(b) for b in bits)) * 2 / 62))
    auto = f'<span class="tag auto" style="--i:2"><i></i>{show(CFG["edition"]["tag"])}</span>' if s["automated"] else ""
    byline = show(CFG["edition"]["byline"]) if s["automated"] else 'By <a href="https://kevinclubb.com/" rel="author">Kevin Clubb</a> · AI Sustained'
    return f"""<header class="stage t-{s['tone']}" data-par data-fx="{s['fx']}" data-fx-seed="{s['seed']}">
      <i class="pat pat-{s['pat']}" aria-hidden="true"></i>
      <div class="stage-in">
        <div class="tags"><span class="tag live" style="--i:0"><i></i>{show(CFG["edition"]["day_tag"]) if s["automated"] else "Breaking"}</span>{status_tag(s)}{auto}{uk_tag(s)}{topic}{pass_tag()}</div>
        <div class="times">{times}</div>
        <div class="{cls}">
          {numwrap}
          <div class="headline{' long' if len(s['headline']) > 55 else ''}">
            <h1>{show(s["headline"])}</h1>
            {f'<p class="full-title">{show(s["title"])}</p>' if s["headline"] != s["title"] else ""}
            {deck}
            <p class="byline">{byline}</p>
          </div>
        </div>
        {MOTION_KEY}
      </div>
      <div class="tape" aria-hidden="true"><div class="tape-run" style="animation-duration:{secs}s">{run}{run}{run}{run}</div></div>
    </header>"""


def key_width(labels, floor=124):
    """One width for every key in a row, set by the longest label."""
    return max(floor, max((len(x) for x in labels), default=0) * 9 + 30)


def hear(s, section):
    """A key that starts the audio at the part that matches this section of the page."""
    a = s["audio"]
    for c in (a["chapters"] if a else []):
        if c["section"] == section:
            return f'<button type="button" class="b3d sm peach js-only" data-at="{c["at"]}" data-hear aria-label="Hear this part: {show(c["label"])}"><i class="ico" aria-hidden="true"></i>Hear it</button>'
    return ""


def listen(s):
    a = s["audio"]
    if not a:
        return "", ""
    src = f'{s["url"]}{esc(a["file"])}'
    bars = "".join(f'<i style="--h:{max(10, round(p * 100))}%;--k:{k}"></i>' for k, p in enumerate(a["peaks"] or [0.35] * 48))
    meta = " · ".join(x for x in [spoken(a["dur"]) if a["dur"] else "", show(a["voice"])] if x)
    chapters = ""
    if a["chapters"]:
        keys = "".join(f'<button type="button" class="b3d sm alt" data-at="{c["at"]}">{show(c["label"])}</button>' for c in a["chapters"])
        chapters = f'<div class="track chapters" role="group" aria-label="Jump to a part" style="--w:{key_width([c["label"] for c in a["chapters"]])}px">{keys}</div>'
    caps, transcript = "", ""
    if a["captions"]:
        data = json.dumps([{"at": c["at"], "text": typo(c["text"])} for c in a["captions"]], ensure_ascii=False).replace("</", "<\\/")
        caps = f'<p class="cap" data-cap aria-hidden="true"></p><script type="application/json" data-caps>{data}</script>'
        transcript = f'<details class="transcript"><summary>Read the transcript</summary><p>{show(" ".join(c["text"] for c in a["captions"]))}</p></details>'
    tone = "butter" if s["tone"] == "peach" else "peach"
    cover = f'<img class="cover" src="{s["url"]}{esc(a["cover"])}" alt="" width="540" height="675" loading="lazy">' if a["cover"] else ""
    panel = f"""<section class="panel tone t-{tone} listen{' has-cover' if cover else ''}" aria-labelledby="listen-h" data-audio data-id="{s['slug']}" data-dur="{a['dur']}" data-rv>
      <i class="pat pat-stripes" aria-hidden="true"></i>
      {kick("listen-h", "Audio")}
      <audio controls preload="none" src="{src}"></audio>
      <div class="listen-grid">
        {cover}
        <div class="listen-main">
          <div class="listen-top">
            <button type="button" class="b3d" data-play aria-label="Play the audio"><i class="ico" aria-hidden="true"></i><span data-play-l data-idle="Listen">Listen</span></button>
            <div class="listen-meta"><b>{show(a["title"])}</b><span>{meta}</span></div>
          </div>
          <div class="wave" data-wave role="slider" tabindex="0" aria-label="Position in the audio" aria-valuemin="0" aria-valuemax="{round(a['dur'])}" aria-valuenow="0">{bars}</div>
          <div class="listen-time"><span data-cur>0:00</span><span data-dur>{mmss(a["dur"]) if a["dur"] else ""}</span></div>
          {caps}
        </div>
      </div>
      {chapters}
      {transcript}
    </section>"""
    mini = '<div class="mini" data-mini><button type="button" class="b3d sm" data-play aria-label="Pause the audio"><i class="ico" aria-hidden="true"></i><span data-play-l data-idle="Play">Play</span></button><span data-mini-t>0:00</span></div>'
    return panel, mini


def reel(s):
    if not s["facts"]:
        return ""
    n = len(s["facts"])
    cards = "\n".join(
        f'        <li class="reel-card"><i class="pat pat-{PATS[i % len(PATS)]}" aria-hidden="true"></i><span class="n" aria-hidden="true">{i + 1}</span><span class="k" aria-hidden="true">Fact {i + 1} of {n}</span><p>{show(x)}</p></li>'
        for i, x in enumerate(s["facts"])
    )
    bars = "<i><b></b></i>" * n
    return f"""<section class="reel facts" aria-labelledby="facts-h" data-car data-reel data-rv>
      {kick("facts-h", "The short version", f'<span class="sec-n js-only" aria-hidden="true"><span data-now>1</span> / {n}</span>')}
      <div class="reel-bars" aria-hidden="true">{bars}</div>
      <ol class="track cyc" data-track tabindex="0" aria-label="Key facts, {n} cards">
{cards}
      </ol>
      <div class="ctl">
        <button type="button" class="b3d sm alt" data-prev>Back</button>
        <button type="button" class="b3d sm butter" data-toggle aria-pressed="false">Pause</button>
        <button type="button" class="b3d sm" data-next>Next</button>
      </div>
    </section>"""


def figure(s):
    f = s["figure"]
    if not f:
        return ""
    note = f'<p class="note">{inline(f["note"])}</p>' if f.get("note") else ""
    if f["kind"] == "counters":
        lanes = "\n".join(
            f'        <div class="lane"><p class="lane-l">{show(ln["label"])}</p><p class="lane-v" data-rate="{ln["rate"]:.12g}" data-prefix="{esc(ln["prefix"])}" data-dec="{ln["dec"]}" data-per="since you opened this page">{esc(ln["prefix"])}{ln["rate"]:.{ln["dec"]}f} <small>a second</small></p></div>'
            for ln in f["lanes"]
        )
        return f"""<section class="panel fig" aria-labelledby="fig-h" data-counters data-rv>
      {kick("fig-h", f["title"], '<span class="sec-n js-only">On this page for <span data-clock>0:00</span></span>')}
      <div class="lanes cyc">
{lanes}
      </div>
      {note}
    </section>"""
    if f["kind"] == "tally":
        dots, i = [], 0
        for k, p in enumerate(f["parts"]):
            for _ in range(p["n"]):
                dots.append(f'<i{" class=b" if k else ""} style="--i:{i}"></i>')
                i += 1
        legend = "".join(f'<li{" class=b" if k else ""}><b>{p["n"]}</b><span>{show(p["label"])}</span></li>' for k, p in enumerate(f["parts"]))
        label = " and ".join(f'{p["n"]} {typo(p["label"])}' for p in f["parts"])
        return f"""<section class="panel fig" aria-labelledby="fig-h" data-rv>
      {kick("fig-h", f["title"])}
      <div class="tally">
        <div class="dots" role="img" aria-label="{esc(label)}">{"".join(dots)}</div>
        <ul class="legend">{legend}</ul>
      </div>
      {note}
    </section>"""
    if f["kind"] == "range":
        lo, hi, v, pre = f["low"], f["high"], f["value"], f["prefix"]
        a, b = min(lo, v), max(hi, v)
        pad = (b - a) * 0.24
        pct = lambda x: round((x - (a - pad)) / ((b + pad) - (a - pad)) * 100, 2)
        label = f'{f["range_label"]}: {pre}{trim(lo)} to {pre}{trim(hi)}. {f["value_label"]}: {pre}{trim(v)}.'
        return f"""<section class="panel fig" aria-labelledby="fig-h" data-rv>
      {kick("fig-h", f["title"])}
      <div class="rng" role="img" aria-label="{esc(typo(label))}">
        <i class="rng-line"></i>
        <span class="rng-band" style="left:{pct(lo)}%;width:{round(pct(hi) - pct(lo), 2)}%"><b>{esc(pre)}{trim(lo)}</b><b>{esc(pre)}{trim(hi)}</b></span>
        <span class="rng-pin" style="left:{pct(v)}%"><span>{esc(pre)}{trim(v)}</span><b>{show(f["value_label"])}</b></span>
      </div>
      <p class="note">{show(f["range_label"])}: {esc(pre)}{trim(lo)} to {esc(pre)}{trim(hi)}. {inline(f["note"]) if f["note"] else ""}</p>
    </section>"""
    if f["kind"] == "board":
        col = lambda cls, tone, title, rows: (
            f'<div class="col {cls} t-{tone}"><h3>{show(title)}</h3><ul>' + "".join(f"<li>{inline(r)}</li>" for r in rows) + "</ul></div>"
            if rows
            else ""
        )
        return f"""<section class="panel fig" aria-labelledby="fig-h" data-rv>
      {kick("fig-h", f["title"])}
      <div class="board">{col("down", "peach", f["down_label"], f["down"])}{col("up", "mint", f["up_label"], f["up"])}</div>
      {note}
    </section>"""
    by = ", ".join(x for x in [f["by"], f["context"]] if x)
    return f"""<figure class="panel tone t-sky fig quote" data-rv>
      <i class="pat pat-rings" aria-hidden="true"></i>
      <blockquote><p><span class="hl">{show(f["text"])}</span></p></blockquote>
      {f'<figcaption>{show(by)}</figcaption>' if by else ''}
    </figure>"""


def share_row(s):
    link = HOST + s["url"]
    text = quote(typo(s["title"]))
    u = quote(link, safe="")
    both = quote(f"{typo(s['title'])} {link}")
    return f"""<section class="share" aria-labelledby="share-h" data-rv>
      {kick("share-h", "Share")}
      <div class="share-grid">
        <button type="button" class="b3d sm wide" data-copy="{link}" hidden>Copy link</button>
        <a class="b3d sm wide alt" href="https://x.com/intent/post?text={text}&amp;url={u}" target="_blank" rel="noopener">X</a>
        <a class="b3d sm wide sky" href="https://www.linkedin.com/sharing/share-offsite/?url={u}" target="_blank" rel="noopener">LinkedIn</a>
        <a class="b3d sm wide mint" href="https://wa.me/?text={both}" target="_blank" rel="noopener">WhatsApp</a>
        <a class="b3d sm wide lilac" href="https://bsky.app/intent/compose?text={both}" target="_blank" rel="noopener">Bluesky</a>
        <a class="b3d sm wide peach" href="mailto:?subject={text}&amp;body={both}">Email</a>
      </div>
    </section>"""


def card(s, i=0, lead=False):
    h = "h2" if lead else "h3"
    card_deck = s["card_deck"] or s["deck"]
    deck = f'<p class="card-deck">{show(card_deck)}</p>' if lead and card_deck else ""
    impact = f'<p class="card-impact"><b>{show(CFG["impact_label"])}:</b> {show(s["impact"])}</p>' if s["impact"] else ""
    go = '<span class="b3d" aria-hidden="true">Read the story</span>' if lead else '<span class="go" aria-hidden="true">Read</span>'
    # data-pub and data-at (the last change) let "Remember my place" mark what is new since a reader's last visit
    return f"""      <a class="card tilt t-{s['tone']}{' card--lead' if lead else ''}" href="{s['url']}" data-topic="{esc(s['topic'])}" data-pub="{iso(s['published'])}" data-at="{iso(s['updated'] or s['published'])}">
        <div class="card-top" data-fx="{s['fx']}" data-fx-seed="{s['seed']}" data-fx-still><i class="pat pat-{s['pat']}" aria-hidden="true"></i><i class="burst" aria-hidden="true"></i>{num(s, i=i) or tiles()}</div>
        <div class="card-body">
          <div class="card-meta">{status_tag(s)}{uk_tag(s)}<time datetime="{iso(s['published'])}">{uk_time(s['published'])}</time></div>
          <{h}>{show(s['headline'])}</{h}>
          {deck}
          {impact}
          {go}
        </div>
      </a>"""


def video_panel(video):
    """An optional inline news film. Keep media files at one stable URL across rebuilds."""
    if not isinstance(video, dict) or LANG:
        return ""
    folder = str(video.get("folder", ""))
    if not re.fullmatch(r"[a-z0-9-]+", folder):
        return ""
    base = f"/assets/news/{folder}"
    if not all(os.path.isfile(f"{base[1:]}/{name}") for name in ("film.mp4", "poster.webp", "captions.vtt")):
        print(f"  note: incomplete video bundle in {base}", file=sys.stderr)
        return ""
    return f"""<section id="watch" class="panel tone t-mint" aria-labelledby="watch-h">
      {kick("watch-h", video["label"])}
      <video controls playsinline preload="none" width="1920" height="1080" aria-label="{esc(video['title'])}"
             poster="{base}/poster.webp" style="display:block;width:100%;height:auto;aspect-ratio:16/9;border-radius:16px;background:var(--forest-deep)">
        <source src="{base}/film.mp4" type="video/mp4">
        <track kind="captions" src="{base}/captions.vtt" srclang="en-GB" label="English">
        <a href="{base}/film.mp4">Watch the film</a>
      </video>
      <p class="note">{show(video['caption'])}</p>
    </section>"""


def story_page(s, stories):
    image = image_for(s)
    modified = s["updated"] or s["published"]
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "NewsArticle",
                "@id": HOST + s["url"] + "#article",
                "headline": typo(s["title"])[:110],
                "description": typo(s["description"]),
                "image": [image],
                "datePublished": iso(s["published"]),
                "dateModified": iso(modified),
                "mainEntityOfPage": HOST + s["url"],
                "url": HOST + s["url"],
                "inLanguage": "en-GB",
                "isAccessibleForFree": True,
                "articleSection": "News",
                "articleBody": s["plain"],
                "author": AUTHOR,
                "publisher": PUBLISHER,
                "publishingPrinciples": HOST + "/ai-disclosure/",
                "speakable": {"@type": "SpeakableSpecification", "cssSelector": [".headline h1", ".deck", ".facts"]},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": HOST + "/"},
                    {"@type": "ListItem", "position": 2, "name": "News", "item": HOST + "/news/"},
                    {"@type": "ListItem", "position": 3, "name": typo(s["seo_title"]), "item": HOST + s["url"]},
                ],
            },
        ],
    }
    art = ld["@graph"][0]
    if s["automated"]:
        # nobody edited an automated write-up, so no person is named as its author
        art["author"] = PUBLISHER
        art["creditText"] = CFG["edition"]["story_note"]
    if s["topic"]:
        art["about"] = {"@type": "Thing", "name": s["topic"]}
        art["keywords"] = s["topic"]
    if s["sources"]:
        art["citation"] = [{"@type": "CreativeWork", "name": x["name"], "url": x["url"]} for x in s["sources"]]
    if s["single_source"]:
        art["backstory"] = "Single-sourced at the time of writing."
    if s["audio"]:
        a = s["audio"]
        art["audio"] = {"@type": "AudioObject", "name": typo(a["title"]), "contentUrl": f'{HOST}{s["url"]}{a["file"]}', "encodingFormat": "audio/mpeg"}
        if a["dur"]:
            art["audio"]["duration"] = f'PT{int(a["dur"]) // 60}M{int(a["dur"]) % 60}S'
        if a["captions"]:
            art["audio"]["transcript"] = typo(" ".join(c["text"] for c in a["captions"]))
    if s["explain"]:
        art["mentions"] = [{"@type": "DefinedTerm", "name": typo(x["term"]), "description": typo(x["meaning"])} for x in s["explain"]]

    listen_panel, mini = listen(s)

    why = ""
    if s["why"]:
        first, rest = (re.split(r"(?<=[.!?])\s+", s["why"], maxsplit=1) + [""])[:2]
        why = f"""<section class="panel tone t-lilac why" aria-labelledby="why-h" data-rv>
      <i class="pat pat-grid" aria-hidden="true"></i>
      {kick("why-h", "Why it matters", hear(s, "why"))}
      <p><span class="hl">{inline(first)}</span> {inline(rest)}</p>
    </section>"""

    film = ""
    if s["film"]:
        f = s["film"]
        pic = (
            f'<span class="film-pic"><img src="{esc(f["poster"])}" alt="" width="1920" height="1080" loading="lazy" decoding="async"><i class="film-play" aria-hidden="true"></i></span>'
            if f["poster"]
            else ""
        )
        meta = f'<span class="film-meta">{show(f["length"])}</span>' if f["length"] else ""
        text = f'<span class="film-d">{inline(f["text"])}</span>' if f["text"] else ""
        film = f"""<section class="panel film" aria-labelledby="film-h" data-rv>
      {kick("film-h", "Watch the film")}
      <a class="film-card{' has-pic' if pic else ''}" href="{esc(f["url"])}">
        {pic}
        <span class="film-txt">{meta}<span class="film-t">{show(f["title"])}</span>{text}<span class="b3d film-go">Play the film</span></span>
      </a>
    </section>"""

    explain = ""
    if s["explain"]:
        cards = "\n".join(
            f'        <button type="button" class="flip" aria-pressed="false"><span class="flip-in"><span class="flip-f"><b>{show(x["term"])}</b><i>Flip for the meaning</i></span><span class="flip-b">{inline(x["meaning"])}</span></span></button>'
            for x in s["explain"]
        )
        explain = f"""<section class="explain" aria-labelledby="exp-h" data-rv>
      {kick("exp-h", "Jargon buster")}
      <div class="flips cyc">
{cards}
      </div>
    </section>"""

    sofar = ""
    if s["timeline"]:
        by_slug = {o["slug"]: o for o in stories}
        rows = []
        for i, e in enumerate(s["timeline"]["events"]):
            o = by_slug.get(e["story"])
            here = o is s
            extra = '<span class="you">You are here</span>' if here else (f'<a class="b3d sm alt" href="{o["url"]}">Read it</a>' if o else "")
            rows.append(f'        <li class="ev{" here" if here else ""}" style="--i:{i}"><span class="when">{show(e["date"])}</span><p>{inline(e["text"])}</p>{extra}</li>')
        sofar = f"""<section class="sofar" aria-labelledby="sofar-h" data-car data-rv>
      {kick("sofar-h", s["timeline"]["title"])}
      <ol class="track belt" data-track tabindex="0" aria-label="Timeline, {len(rows)} events">
{chr(10).join(rows)}
      </ol>
      <div class="ctl">
        <button type="button" class="b3d sm alt" data-prev>Earlier</button>
        <button type="button" class="b3d sm" data-next>Later</button>
      </div>
    </section>"""

    watch = ""
    if s["next"]:
        watch = (
            f'<section class="watch" aria-labelledby="watch-h" data-rv>\n      {kick("watch-h", "What to watch next", hear(s, "next"))}\n      <ul class="next cyc">\n'
            + "\n".join(f"        <li>{inline(x)}</li>" for x in s["next"])
            + "\n      </ul>\n    </section>"
        )

    updates = ""
    if s["updates"]:
        rows = "\n".join(
            f'        <li class="ev" style="--i:{i}"><time class="when" datetime="{iso(u["at"])}">{uk_time(u["at"])}</time><p>{inline(u["text"])}</p></li>'
            for i, u in enumerate(s["updates"])
        )
        updates = f"""<section class="updates" aria-labelledby="upd-h" data-car data-rv>
      {kick("upd-h", "Updates, newest first")}
      <ol class="track belt" data-track tabindex="0" aria-label="Updates">
{rows}
      </ol>
    </section>"""

    sources = ""
    if s["sources"] or s["single_source"]:
        note = (
            '\n      <p class="single"><strong>Single-sourced.</strong> One outlet is reporting this so far. Treat it as unconfirmed until a second source stands it up.</p>'
            if s["single_source"]
            else ""
        )
        rows = "\n".join(
            f'        <li><a class="chip" href="{esc(x["url"])}" target="_blank" rel="noopener"><span>{show(x["name"])}</span></a></li>'
            for x in s["sources"]
        )
        if s["automated"]:
            note = f'\n      <p class="single auto-note"><strong>{show(CFG["edition"]["tag"])}.</strong> {auto_note(False)}</p>' + note
        sources = f'<section class="sources" aria-labelledby="src-h" data-rv>\n      {kick("src-h", "Sources")}{note}\n      <ol class="srcs">\n{rows}\n      </ol>\n    </section>'

    # A connected piece (content/relations.json) goes after the sources, ahead of the generic promotions.
    connected = REL.marked(s["url"], LANG or "en", news=True) if REL else ""
    related = ""
    if s["related"] and not (REL and s["related"] in REL.targets(s["url"])):
        related = f'<p class="ai-note">Go deeper: <a href="{esc(s["related"])}">read the editorial</a>.</p>'

    shot = ""
    if s["image"]:
        cap = f'<figcaption>{show(s["image_caption"])}</figcaption>' if s["image_caption"] else ""
        shot = f'<figure class="shot"><img src="{s["url"]}{esc(s["image"])}" alt="{show(s["image_alt"])}" loading="lazy">{cap}</figure>'
    story_right = hear(s, "story") or f'<span class="sec-n">{s["read"]} min read</span>'

    others = [o for o in stories if o is not s]
    others = [o for o in others if s["topic"] and o["topic"] == s["topic"]] + [o for o in others if not s["topic"] or o["topic"] != s["topic"]]
    if s["more"]:
        by_slug = {o["slug"]: o for o in others}
        for x in s["more"]:
            if x not in by_slug:
                print(f"  note: {s['file']}: more: no story with the slug {x}", file=sys.stderr)
        picked = [by_slug[x] for x in s["more"] if x in by_slug]
        others = picked + [o for o in others if o not in picked]
    others = others[:3]
    more = ""
    if others:
        more = (
            f'<section class="more" aria-labelledby="more-h" data-rv>\n    {kick("more-h", "More news")}\n    <div class="cards">\n'
            + "\n".join(card(o, i) for i, o in enumerate(others))
            + '\n    </div>\n  </section>\n  <p class="more-all"><a class="b3d alt" href="/news/">Every story</a></p>'
        )

    who = "AI Sustained" if s["automated"] else "Kevin Clubb"
    ai_note = auto_note() if s["automated"] else 'Drafted with AI, then checked and edited by Kevin. <a href="/ai-disclosure/">How we use AI</a>.'
    page = head(page_title(typo(s["seo_title"])), typo(s["description"]), s["url"], image, "article", ld,
                f'<meta property="article:published_time" content="{iso(s["published"])}">\n'
                f'<meta property="article:modified_time" content="{iso(modified)}">\n'
                f'<meta property="article:author" content="{who}">\n<meta property="article:section" content="News">\n', author=who)
    page += site_nav(s["url"]) + f"""
<main id="main" class="wrap page">
  <div class="bar">
    <a href="/news/" aria-label="News: every story">{tiles()}</a>
    <div class="bar-meta"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/news/">News</a> / <span aria-current="page">{show(s["seo_title"])}</span></nav><span>{uk_day(s["published"])}</span></div>
  </div>
  <article class="page">
    {stage(s)}
    <p class="ai-note ai-note--top">{ai_note}</p>
    {listen_panel}
    {video_panel(s.get("video"))}
    {reel(s)}
    <section class="panel story{' has-shot' if shot else ''}" aria-labelledby="story-h" data-rv>
      {kick("story-h", CFG["edition"]["story_kick"] if s["automated"] else "The story, as first reported", story_right)}
      <div class="story-grid">
        <div class="prose">
{s["body"]}
        </div>
        {shot}
      </div>
    </section>
    {updates}
    {figure(s)}
    {why}
    {pass_block()}
    {film}
    {explain}
    {sofar}
    {watch}
    {sources}
    {connected}
    {related}
    {share_row(s)}
    <p class="ai-note">{ai_note}</p>
  </article>
  {cta_block()}
  {more}
  {play_block()}
</main>
{mini}
""" + FOOTER.format(year=s["published"].year) + SCRIPTS
    return page


# ------------------------------------------------------- the daily edition
# One file per day in content/news/daily/ (YYYY-MM-DD.md, front matter only), written by scripts/daily-edition.py:
# the five stories it wrote up that day (slug, summary, outlet, url of the report) and the next five as links.
# The pages say plainly that nobody edits the edition (Kevin, 29 Dec 2026: "completely clear that this is an
# automated consolidated job"). Until the first edition file exists, nothing on the site changes.
DAILY = os.path.join(SRC, "daily")
EDITIONS = []   # newest first; set in main()
SKIP = 1        # how many stories sit above the "More stories" list: the headline story, or the newest edition's stories
TOP = []        # at most one story Kevin wrote and marked `top: true`, newer than the newest edition; set in main()


def top_story(stories):
    """A story Kevin filed by hand with `top: true` leads the front page until the next edition is published
    (Kevin, 31 Dec 2026: "promote this story to the top story on the news page... demote everything by one space").
    It must be the newest story and newer than the newest edition, so an old flag never holds the top slot."""
    if EDITIONS and stories and stories[0]["top"] and not stories[0]["automated"] and stories[0]["published"] > EDITIONS[0]["published"]:
        return stories[0]
    return None


def long_day(d):
    return f'{d.strftime("%A")} {d.day} {d.strftime("%B %Y")}'


def web(url):
    url = str(url or "").strip()
    return url if re.match(r"https://[^\s\"'<>]+$", url) else ""


def load_editions(stories):
    out, by = [], {s["slug"]: s for s in stories}
    if not os.path.isdir(DAILY):
        return out
    for name in sorted(os.listdir(DAILY)):
        dated = re.match(r"(\d{4}-\d{2}-\d{2})\.md$", name)
        if not dated:
            continue
        m = re.match(r"^---\s*\n([\s\S]*?)\n---\s*\n?", read(os.path.join(DAILY, name)))
        try:
            fm = (yaml.safe_load(m.group(1)) or {}) if m else {}
        except yaml.YAMLError as e:
            print(f"  skipped daily/{name}: front matter does not parse ({e})", file=sys.stderr)
            continue
        if not isinstance(fm, dict) or fm.get("draft"):
            continue
        items = []
        for x in fm.get("stories") or []:
            s = by.get(slugify((x or {}).get("slug") or "")) if isinstance(x, dict) else None
            if not s:
                print(f"  note: daily/{name}: no story with the slug {x.get('slug') if isinstance(x, dict) else x}", file=sys.stderr)
                continue
            first = s["sources"][0] if s["sources"] else {"name": "", "url": ""}
            items.append({
                "story": s,
                "summary": str(x.get("summary") or s["deck"]).strip(),
                "outlet": str(x.get("outlet") or first["name"]).strip(),
                "source": web(x.get("url")) or web(first["url"]),
            })
        more = [
            {"title": str(x.get("title")).strip(), "outlet": str(x.get("outlet") or "").strip(), "url": web(x.get("url"))}
            for x in fm.get("more") or []
            if isinstance(x, dict) and x.get("title") and web(x.get("url"))
        ]
        if not items:
            print(f"  skipped daily/{name}: none of its stories has a file", file=sys.stderr)
            continue
        day = datetime.date.fromisoformat(dated.group(1))
        out.append({
            "key": dated.group(1),
            "day": day,
            "published": as_dt(fm.get("published")) or as_dt(dated.group(1)),
            "items": items,
            "more": more,
            "url": f"/news/daily/{dated.group(1)}/",
        })
    out.sort(key=lambda e: e["key"], reverse=True)
    return out


def auto_note(link=True):
    """The line that says a story was written and published with nobody editing it."""
    E = CFG["edition"]
    if link:
        return f'{show(E["tag"])}. {show(E["story_note"])} <a href="/ai-disclosure/">{show(E["notice_more"])}</a>.'
    return f'{show(E["story_note"])} {show(E["notice_error"])} <a href="{esc(E["notice_mail"])}">{show(E["notice_tell"])}</a>.'


def stat_line(s):
    """The one number that matters with what it measures beside it (a bare number says nothing). With no number, the
    story's second sentence takes its place."""
    if s["hero"]:
        return f'<p class="st"><b>{show(s["hero"])}</b><span>{show(s["hero_label"])}</span></p>'
    words = s["card_deck"] or s["deck"]
    return f'<p class="st st--words"><span>{show(words)}</span></p>' if words else ""


def edition_front(ed, page_date=""):
    """The Daily News: the whole edition as a newspaper front page, and the only header on the page it leads.
    A compact nameplate, how it is made as four short steps on one line (never a paragraph), the top story with its
    summary, and the other stories as headline rows that open their summary and links. The coloured band of each
    story carries its headline. On the index page_date is empty; an edition's own page passes its date for the h1."""
    E = CFG["edition"]
    n = len(EDITIONS) - EDITIONS.index(ed)
    items = ed["items"]
    hand = TOP[0] if TOP and not page_date and ed is EDITIONS[0] else None
    if hand:   # Kevin's own story takes first place and every story of the edition moves down one
        items = [{"story": hand, "summary": hand["deck"], "outlet": E["hand_by"], "source": "", "hand": True}] + items
    wide = key_width([E["read"], E["source"]] + ([E["read_hand"]] if hand else []))
    total = len(items)

    def band(x, i):
        s = x["story"]
        rank = show(E["rank"]).replace("{n}", str(i)).replace("{a}", str(total))
        topic = f'<span class="ed-topic">{show(s["topic"])}</span>' if s["topic"] else ""
        return (
            f'<a class="hb" href="{s["url"]}" data-cta="edition_story" data-fx="{s["fx"]}" data-fx-seed="{s["seed"]}" data-fx-still>'
            f'<i class="burst" aria-hidden="true"></i><span class="hb-meta"><span class="ed-rank"><span class="vh">{rank}: </span>'
            f'<b aria-hidden="true">{i}</b></span>{topic}</span><h2 class="hb-h">{show(s["headline"])}</h2></a>'
        )

    def detail(x):
        s = x["story"]
        src = (
            f'<a class="b3d sm alt" style="--w:{wide}px" href="{esc(x["source"])}" target="_blank" rel="noopener">{show(E["source"])}</a>'
            if x["source"] else ""
        )
        outlet = f'<span class="ed-by">{show(x["outlet"])}</span>' if x["outlet"] else ""
        return (
            f'<p class="ed-sum">{inline(x["summary"])}</p>\n'
            f'          <div class="ed-keys"><a class="b3d sm" style="--w:{wide}px" href="{s["url"]}" data-cta="edition_story">{show(E["read_hand" if x.get("hand") else "read"])}</a>{src}{outlet}</div>'
        )

    lead = items[0]
    rows = "\n".join(
        f'        <li class="bs-row t-{x["story"]["tone"]}">{band(x, i)}\n'
        f'          <details><summary>{stat_line(x["story"])}<span class="vh">{show(E["sum_label"])}</span></summary>\n'
        f"          {detail(x)}</details>\n        </li>"
        for i, x in enumerate(items[1:], 2)
    )
    rows = f'\n      <ol class="bs-list" start="2">\n{rows}\n      </ol>' if rows else ""
    more = ""
    if ed["more"]:
        links = "\n".join(
            f'        <li><a href="{esc(x["url"])}" target="_blank" rel="noopener nofollow">{show(x["title"])}</a>'
            + (f' <span class="ed-by">{show(x["outlet"])}</span>' if x["outlet"] else "")
            + "</li>"
            for x in ed["more"]
        )
        more = f"""
    <details class="ed-more">
      <summary>{show(E["more_label"])}<span class="ed-n">{len(ed["more"])}</span></summary>
      <p class="note">{show(E["more_note"])}</p>
      <ul>
{links}
      </ul>
    </details>"""
    steps = "".join(f"<li><b>{i}</b>{show(E[f'step{i}'])}</li>" for i in (1, 2, 3, 4))
    own = "" if page_date else f' <a href="{ed["url"]}" data-cta="edition_open">{show(E["permalink"])}</a>.'
    suffix = f": {show(E['page_h1']).replace('{date}', page_date)}" if page_date else show(E["tagline"])
    return f"""<section class="edition bs" aria-labelledby="ed-h">
    <header class="bs-mast">
      <div class="bs-top">
        <h1 class="bs-name" id="ed-h">{show(E["name"])}<span class="vh">{suffix}</span></h1>
        <p class="bs-meta"><b>{show(E["rail_time"])}</b><time datetime="{ed["key"]}">{long_day(ed["day"])}</time><span>{show(E["rail_no"]).replace("{n}", str(n))}</span></p>
      </div>
      <div class="bs-how">
        <div class="bs-win"><div class="bs-run"><ol aria-label="{esc(E["steps_label"])}">{steps}</ol><ol class="bs-dup" aria-hidden="true">{steps}</ol></div></div>
        <span class="bs-end"><a href="/ai-disclosure/">{show(E["notice_more"])}</a>{MOTION_KEY}</span>
      </div>
    </header>
    <div class="bs-grid">
      <article class="fc t-{lead["story"]["tone"]}">
        {band(lead, 1)}
        <div class="fb">
          {stat_line(lead["story"])}
          {detail(lead)}
        </div>
      </article>{rows}
    </div>
    <div class="bs-foot">{more}
      <p class="bs-note">{show(E["foot_hand" if hand else "foot"])} {show(E["notice_error"])} <a href="{esc(E["notice_mail"])}">{show(E["notice_tell"])}</a>. <a href="/ai-disclosure/">{show(E["notice_more"])}</a>.{own}</p>
    </div>
  </section>"""


def edition_page(ed, n=1):
    E = CFG["edition"]
    date = long_day(ed["day"])
    title, h1 = E["page_title"].replace("{date}", f'{ed["day"].day} {ed["day"].strftime("%b %Y")}'), E["page_h1"].replace("{date}", date)
    desc = typo(" ".join(x["story"]["title"] + "." for x in ed["items"]))
    if len(desc) > DESC_MAX:
        desc = typo(E["page_standfirst"])
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": HOST + ed["url"],
                "name": typo(h1),
                "description": desc,
                "url": HOST + ed["url"],
                "datePublished": iso(ed["published"]),
                "inLanguage": "en-GB",
                "isPartOf": {"@type": "WebSite", "name": "AI Sustained", "url": HOST + "/"},
                "publisher": PUBLISHER,
                "publishingPrinciples": HOST + "/ai-disclosure/",
                "creditText": CFG["edition"]["notice"],
                "mainEntity": {
                    "@type": "ItemList",
                    "numberOfItems": len(ed["items"]),
                    "itemListElement": [
                        {"@type": "ListItem", "position": i, "url": HOST + x["story"]["url"], "name": typo(x["story"]["title"])}
                        for i, x in enumerate(ed["items"], 1)
                    ],
                },
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": HOST + "/"},
                    {"@type": "ListItem", "position": 2, "name": "News", "item": HOST + "/news/"},
                    {"@type": "ListItem", "position": 3, "name": typo(h1), "item": HOST + ed["url"]},
                ],
            },
        ],
    }
    image = f"{HOST}/news/og.jpg" if os.path.exists(os.path.join(OUT, "og.jpg")) else HOST + "/og-card.png"
    others = [o for o in EDITIONS if o is not ed][:6]
    earlier = ""
    if others:
        wide = key_width([f'{o["day"].day} {o["day"].strftime("%b")}' for o in others])
        keys = "".join(f'<a class="b3d sm alt" style="--w:{wide}px" href="{o["url"]}">{o["day"].day} {o["day"].strftime("%b")}</a>' for o in others)
        earlier = f"""<section class="ed-earlier" aria-labelledby="edx-h">
    {kick("edx-h", E["earlier"])}
    <div class="ed-keys">{keys}</div>
  </section>"""
    page = head(title, desc, ed["url"], image, "website", ld, author="AI Sustained")
    page += site_nav(ed["url"]) + f"""
<main id="main" class="wrap page home edition-page">
  <div class="bar">
    <a href="/news/" aria-label="News: every story">{tiles()}</a>
    <div class="bar-meta"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/news/">News</a> / <span aria-current="page">{show(E["day_tag"])}</span></nav><span>{date}</span></div>
  </div>
  {edition_front(ed, date)}
  {earlier}
  <p class="more-all"><a class="b3d alt" href="/news/">{show(E["all"])}</a></p>
  {pass_block()}
  {cta_block()}
  {play_block()}
</main>
""" + FOOTER.format(year=ed["day"].year) + SCRIPTS
    return page


def day_groups(stories):
    """The cards under the headline story, under two dividers: the newest day in the list, with its date
    (scripts/news/news.js calls it Today or Yesterday when it is, by the UK calendar), and "Earlier" for the rest.
    One divider per day would leave rows with a single card on wide screens while most days carry one or two."""
    if len(stories) <= SKIP:
        return ""
    first = stories[SKIP]["published"].astimezone(UK).date()

    def divider(key, label):
        return f'      <div class="day" data-day="{key}"><span class="tag"><i></i>{label}</span></div>'

    out = [divider(first.isoformat(), f'<time datetime="{first.isoformat()}">{first.strftime("%A")} {first.day} {first.strftime("%b %Y")}</time>')]
    earlier, auto_seen, broke = False, any(x["automated"] for x in stories[:SKIP]), False
    for i, s in enumerate(stories[SKIP:], SKIP):
        day = s["published"].astimezone(UK).date()
        if not earlier and day != first:
            out.append(divider("earlier", "Earlier"))
            earlier = True
        if EDITIONS and auto_seen and not s["automated"] and not broke:
            # where the automated editions begin: everything under this line was chosen and checked by hand
            start = EDITIONS[-1]["day"]
            words = show(CFG["edition"]["breaker"]).replace("{date}", f'<time datetime="{start.isoformat()}">{start.day} {start.strftime("%B %Y")}</time>')
            out.append(f'      <p class="breaker" data-breaker>{words}</p>')
            broke = True
        auto_seen = auto_seen or s["automated"]
        out.append(card(s, i))
    out.append(f'      <p class="empty none" data-none hidden>{show(CFG["filter_none"])}</p>')
    return "\n".join(out)


TOPIC_LINKS = set()   # topics the index's menu offers; filled by list_topics() before any page is written


def list_topics(stories):
    """Topics of the stories UNDER the headline story, most stories first. The headline story stays put whatever the
    filter says, so it is not counted: every number in the menu is the number of cards the reader then sees."""
    topics = {}
    for s in stories[SKIP:]:
        if s["topic"]:
            topics[s["topic"]] = topics.get(s["topic"], 0) + 1
    return sorted(topics.items(), key=lambda kv: (-kv[1], kv[0]))


def topic_filter(stories):
    """The topic filter: ONE small key ("Topics") in the "More stories" row that opens a quiet menu, a line per topic
    with its colour dot, name and story count (Kevin, 19 Dec 2026: the row of keys was "just a whole bunch of
    buttons", wanted "more discreet"). Every word is in scripts/news/config.json under "filter" and is written
    here, not in news.js, so a translated page needs no script change. data-filter (the topic as written in the
    story files) and data-slug (for /news/#topic=slug) are keys: never translate them. Returns (key and menu, the
    line that names the topic in use)."""
    topics = list_topics(stories)
    if len(topics) < 2:
        return "", ""
    F = CFG["filter"]
    total = len(stories) - SKIP
    top = topics[0][1]   # the bar behind a line is its share of the biggest topic

    def count(n):
        return show(F["count_one"] if n == 1 else F["count_many"].replace("{n}", str(n)))

    def opt(value, slug, label, n, tone, on=False):
        return (
            f'<button type="button" class="filt-opt{" t-" + tone if tone else ""}" role="menuitemradio" aria-checked="{"true" if on else "false"}" '
            f'data-filter="{esc(value)}" data-slug="{slug}" data-count="{count(n)}" style="--p:{min(100, max(18, round(100 * n / top)))}%">'
            f'<i aria-hidden="true"></i><span class="filt-name">{show(label)}</span><b>{n}</b></button>'
        )

    opts = opt("*", "", F["all"], total, "", on=True) + "".join(
        opt(t, slugify(t), t, n, tone) for (t, n), tone in zip(topics, ["mint", "lilac", "peach", "sky", "butter"] * 8)
    )
    key = (
        '<div class="filt js-only" data-filt>'
        f'<button type="button" class="b3d sm alt filt-key" data-filt-key aria-haspopup="true" aria-expanded="false" aria-controls="filt-menu">{show(F["key"])}<i class="filt-caret" aria-hidden="true"></i></button>'
        f'<div class="filt-menu" id="filt-menu" role="menu" aria-label="{show(F["heading"])}" hidden>'
        f'<p class="filt-h" aria-hidden="true">{show(F["heading"])}</p>{opts}</div>'
        "</div>"
    )
    now = (
        '<p class="filt-now" data-filt-now hidden><span class="tag" role="status"><i></i><span data-filt-name></span>'
        '<span class="filt-sep" aria-hidden="true">&middot;</span><span data-filt-count></span></span>'
        f'<button type="button" class="filt-clear" data-filt-clear>{show(F["clear"])}</button></p>'
    )
    return key, now


def since_key():
    """"Remember my place": a key that only appears with script on. Nothing is kept until the reader presses it; then
    the time of the visit stays in their browser (ais_news_last_visit), never sent. Labels: scripts/news/config.json."""
    L = {k: typo(v) for k, v in CFG["since"].items()}
    return (
        f'<div class="since" data-since hidden data-labels="{esc(json.dumps(L, ensure_ascii=False))}">'
        f'<button type="button" class="b3d sm alt" data-since-key style="--w:{key_width([L["remember"], L["forget"]])}px" title="{esc(L["remember_hint"])}">{esc(L["remember"])}</button>'
        "</div>"
    )


INDEX_TITLE = "AI news, the moment it lands | AI Sustained"
INDEX_DESC = (
    "AI news from AI Sustained: the headline, the one number that matters, the key facts, "
    "why it matters and the sources. Short reads, newest first."
)


def index_page(stories):
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": HOST + "/news/",
                "name": "AI news",
                "description": INDEX_DESC,
                "url": HOST + "/news/",
                "inLanguage": "en-GB",
                "isPartOf": {"@type": "WebSite", "name": "AI Sustained", "url": HOST + "/"},
                "publisher": PUBLISHER,
                "mainEntity": {
                    "@type": "ItemList",
                    "itemListOrder": "https://schema.org/ItemListOrderDescending",
                    "numberOfItems": len(stories),
                    "itemListElement": [
                        {"@type": "ListItem", "position": i, "url": HOST + s["url"], "name": typo(s["title"])}
                        for i, s in enumerate(stories, 1)
                    ],
                },
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": HOST + "/"},
                    {"@type": "ListItem", "position": 2, "name": "News", "item": HOST + "/news/"},
                ],
            },
        ],
    }
    # the fixed picture (news/og.jpg) names no story, so long-kept previews such as a LinkedIn Featured card never go stale
    image = f"{HOST}/news/og.jpg" if os.path.exists(os.path.join(OUT, "og.jpg")) else (image_for(stories[0]) if stories else HOST + "/og-card.png")
    ed = EDITIONS[0] if EDITIONS else None
    E = CFG["edition"]
    lead = "" if ed else (card(stories[0], 0, lead=True) if stories else '<p class="empty">No stories yet.</p>')
    cards = day_groups(stories)
    filt_key, filt_now = topic_filter(stories)
    latest = f'<span class="tag live" style="--i:0"><i></i>Latest {uk_short(stories[0]["published"])}</span>' if stories else ""
    count = f'<span class="tag" style="--i:1"><i></i>{len(stories)} stories</span>' if stories else ""
    run = "".join(f"<span>{show(s['headline'])}</span>" for s in stories[:8])
    marq = f'<div class="marq" aria-hidden="true"><div class="tape-run">{run}{run}</div></div>' if stories else ""
    if ed:
        ld["@graph"][0]["description"] = E["description"]
        ld["@graph"][0]["creditText"] = E["notice"]
        h1 = f'<h1><span class="vh">{show(E["h1_prefix"])}</span>{E["h1"]}</h1>'
        standfirst = f'<p class="standfirst">{show(E["standfirst"])}<span class="sf-more">{E["standfirst_more"]}</span></p>'
    else:
        h1 = '<h1><span class="vh">News: </span>AI news, <em>the moment it lands.</em></h1>'
        standfirst = '<p class="standfirst">The headline, the one number that matters, the key facts and the sources.<span class="sf-more"> Short reads, newest first. For the long reads, see <a href="/articles/">the editorials</a>.</span></p>'
    # once an edition exists it is the whole top of the page: no second header, no panel of small print above it
    front = edition_front(ed) if ed else f"""  <header class="stage t-mint" data-fx="marble" data-fx-seed="3">
    <i class="pat pat-dots" aria-hidden="true"></i><i class="pat bl pat-rings" aria-hidden="true"></i>
    {SKYLINE}
    <div class="stage-in">
      <div class="tags">{latest}{count}{pass_tag(2)}</div>
      {tiles("big", chime=True)}
      {h1}
      {standfirst}
      {MOTION_KEY}
    </div>
  </header>
  {marq}
  <div class="lead-wrap">
{lead}
  </div>"""
    page = head(E["title"] if ed else INDEX_TITLE, E["description"] if ed else INDEX_DESC, "/news/", image, "website", ld)
    page += site_nav("/news/") + f"""
<main id="main" class="wrap page home">
{front}
  <section aria-labelledby="all-h"{'' if len(stories) > SKIP else ' hidden'}>
    {kick("all-h", "More stories", f'<div class="sec-tools">{filt_key}{since_key()}</div>')}
    <p class="since-why" data-since-why hidden></p>
    <p class="since-note" data-since-note role="status"></p>
    {filt_now}
    <div class="cards" data-grid>
{cards}
    </div>
  </section>
  {pass_block()}
  {cta_block()}
  {play_block()}
</main>
""" + FOOTER.format(year=stories[0]["published"].year if stories else datetime.date.today().year) + SCRIPTS
    return page


# --------------------------------------------------------------- share image
RGB = {
    "butter": ((248, 241, 180), (253, 250, 220), (218, 208, 127)),
    "mint": ((216, 243, 220), (240, 251, 242), (166, 211, 178)),
    "lilac": ((221, 212, 246), (243, 239, 253), (184, 170, 230)),
    "peach": ((255, 217, 197), (255, 239, 230), (239, 176, 150)),
    "sky": ((205, 230, 244), (234, 245, 251), (155, 200, 225)),
}


def share_image(s, path):
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        return False
    import math

    W, H = 1200, 630
    FOREST, INK, ACID = (27, 67, 50), (10, 15, 12), (232, 255, 58)
    tone, hi, edge = RGB[s["tone"]]
    fdir = os.path.join(HERE, "fonts")

    def font(name, size):
        return ImageFont.truetype(os.path.join(fdir, name), size)

    def logo(p, height, floor=40):
        im = Image.open(p).convert("RGBA")
        im.putalpha(im.getchannel("A").point(lambda a: 0 if a < floor else a))  # strip the faint backing plate
        return im.resize((round(im.width * height / im.height), height), Image.LANCZOS)

    def wrap(text, fnt, width, draw):
        lines, line = [], ""
        for word in text.split():
            test = (line + " " + word).strip()
            if draw.textlength(test, font=fnt) <= width or not line:
                line = test
            else:
                lines.append(line)
                line = word
        return lines + ([line] if line else [])

    def balanced(text, fnt, width, draw):
        """Same number of lines as a plain wrap, but with the lines evened out."""
        n = len(wrap(text, fnt, width, draw))
        lo, hi = width * 0.35, width
        for _ in range(12):
            mid = (lo + hi) / 2
            if len(wrap(text, fnt, mid, draw)) <= n:
                hi = mid
            else:
                lo = mid
        return wrap(text, fnt, hi, draw)

    SS = 2  # draw at twice the size, then scale down for smooth edges
    img = Image.new("RGB", (W * SS, H * SS), hi)
    d = ImageDraw.Draw(img)
    S = lambda v: int(v * SS)
    # soft colour fields
    d.ellipse((S(-260), S(-320), S(520), S(420)), fill=tone)
    d.ellipse((S(760), S(180), S(1500), S(900)), fill=tone)
    # sunburst behind the number
    cx, cy = S(250), S(318)
    ray = tuple(int(t * 0.86 + e * 0.14) for t, e in zip(hi, edge))
    for k in range(20):
        a0, a1 = math.radians(k * 18), math.radians(k * 18 + 7)
        r = S(560)
        d.polygon([(cx, cy), (cx + r * math.cos(a0), cy + r * math.sin(a0)), (cx + r * math.cos(a1), cy + r * math.sin(a1))], fill=ray)
    # dot field, top right
    for y in range(0, 230, 22):
        for x in range(0, 380, 22):
            fade = max(0.0, 1 - ((380 - x) / 380 + y / 230) / 1.15)
            if fade > 0.12:
                r = 3.4 * fade
                d.ellipse((S(W - 400 + x - r), S(140 + y - r), S(W - 400 + x + r), S(140 + y + r)), fill=edge)
    # BREAKING tiles
    tones = ["butter", "mint", "lilac", "peach", "sky", "butter", "mint", "lilac"]
    tf = font("SpaceGrotesk-Bold.ttf", S(40))
    x = 44
    for ch, tn in zip(TILES, tones):
        t_tone, t_hi, t_edge = RGB[tn]
        d.rounded_rectangle((S(x), S(50), S(x + 62), S(112)), radius=S(17), fill=t_edge)
        d.rounded_rectangle((S(x), S(42), S(x + 62), S(104)), radius=S(17), fill=t_tone, outline=tuple(int(c * 0.86) for c in t_edge), width=S(1.5))
        d.text((S(x + 31), S(73)), ch, font=tf, fill=FOREST, anchor="mm")
        x += 68
    mono = font("JetBrainsMono-SemiBold.ttf", S(21))
    d.text((S(W - 44), S(74)), uk_day(s["published"]).upper(), font=mono, fill=FOREST, anchor="rm")
    # hero number with a soft tinted edge
    left, text_left = 48, 48
    if s["hero"]:
        hero = typo(s["hero"])
        size = 230
        hf = font("Fraunces-Black.ttf", S(size))
        while d.textlength(hero, font=hf) > S(430) and size > 64:
            size -= 6
            hf = font("Fraunces-Black.ttf", S(size))
        w = d.textlength(hero, font=hf)
        d.text((S(left), S(322 + 7)), hero, font=hf, fill=edge, anchor="lm")
        d.text((S(left), S(322)), hero, font=hf, fill=FOREST, anchor="lm")
        text_left = left + int(w / SS) + 56
    # headline
    size, width = 64, W - text_left - 52
    while True:
        hf2 = font("SpaceGrotesk-Bold.ttf", S(size))
        lines = balanced(typo(s["headline"]), hf2, S(width), d)
        if len(lines) * size * 1.07 <= 276 or size <= 32:
            break
        size -= 4
    y = 322 - len(lines) * size * 1.07 / 2
    for ln in lines:
        d.text((S(text_left), S(y)), ln, font=hf2, fill=FOREST)
        y += size * 1.07
    if s["hero_label"]:
        lf_size = 20
        lf = font("JetBrainsMono-SemiBold.ttf", S(lf_size))
        label = typo(s["hero_label"]).upper()
        while d.textlength(label, font=lf) > S(W - 96) and lf_size > 13:
            lf_size -= 1
            lf = font("JetBrainsMono-SemiBold.ttf", S(lf_size))
        d.text((S(left), S(474)), label, font=lf, fill=FOREST)
    # brand strip with the real logo files
    d.rectangle((0, S(H - 104), S(W), S(H)), fill=FOREST)
    d.rectangle((0, S(H - 104), S(W), S(H - 98)), fill=ACID)
    img = img.resize((W, H), Image.LANCZOS)
    mark = logo("learn/logo_mark_white.png", 60)
    word = logo("learn/wordmark_white.png", 38)
    img.paste(mark, (44, H - 80), mark)
    img.paste(word, (44 + mark.width + 16, H - 69), word)
    d = ImageDraw.Draw(img)
    d.text((W - 44, H - 49), "ai-sustained.com/news", font=font("JetBrainsMono-SemiBold.ttf", 22), fill=ACID, anchor="rm")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "JPEG", quality=88, optimize=True)
    return True


def image_key(s):
    return "|".join(["v4", s["headline"], s["hero"], s["hero_label"], s["tone"], iso(s["published"])[:10]])


INDEX_IMAGE_KEY = "index-v3"   # bump to redraw news/og.jpg


def index_image(path):
    """The fixed share picture for /news/ itself (news/og.jpg, 10 Dec 2026). It names no story, so a preview that a
    site keeps for weeks (a LinkedIn Featured card, say) never shows an old headline. Same parts as a story picture:
    BREAKING tiles, pastel ground, forest brand strip with the real logo files."""
    try:
        from PIL import Image, ImageDraw, ImageFilter, ImageFont
    except ImportError:
        return False

    W, H = 1200, 630
    FOREST, ACID = (27, 67, 50), (232, 255, 58)
    fdir = os.path.join(HERE, "fonts")

    def font(name, size):
        return ImageFont.truetype(os.path.join(fdir, name), size)

    def logo(p, height, floor=40):
        im = Image.open(p).convert("RGBA")
        im.putalpha(im.getchannel("A").point(lambda a: 0 if a < floor else a))
        return im.resize((round(im.width * height / im.height), height), Image.LANCZOS)

    SS = 2
    S = lambda v: int(v * SS)
    # pastel ground: one soft field in each of the five tones, blurred together like the page's moving ground
    ground = Image.new("RGB", (W * SS, H * SS), (247, 244, 233))
    g = ImageDraw.Draw(ground)
    for tn, box in (("sky", (-240, -280, 520, 360)), ("lilac", (760, -260, 1460, 300)), ("mint", (-200, 280, 560, 860)),
                    ("peach", (480, 330, 1120, 840)), ("butter", (900, 200, 1520, 760))):
        g.ellipse(tuple(S(v) for v in box), fill=RGB[tn][0])
    img = ground.filter(ImageFilter.GaussianBlur(S(70)))
    d = ImageDraw.Draw(img)
    # dot field, top right (as on the story pictures)
    edge = RGB["lilac"][2]
    for y in range(0, 230, 22):
        for x in range(0, 380, 22):
            fade = max(0.0, 1 - ((380 - x) / 380 + y / 230) / 1.15)
            if fade > 0.12:
                r = 3.4 * fade
                d.ellipse((S(W - 400 + x - r), S(140 + y - r), S(W - 400 + x + r), S(140 + y + r)), fill=edge)
    # BREAKING tiles
    tones = ["butter", "mint", "lilac", "peach", "sky", "butter", "mint", "lilac"]
    tf = font("SpaceGrotesk-Bold.ttf", S(40))
    x = 44
    for ch, tn in zip(TILES, tones):
        t_tone, t_hi, t_edge = RGB[tn]
        d.rounded_rectangle((S(x), S(50), S(x + 62), S(112)), radius=S(17), fill=t_edge)
        d.rounded_rectangle((S(x), S(42), S(x + 62), S(104)), radius=S(17), fill=t_tone, outline=tuple(int(c * 0.86) for c in t_edge), width=S(1.5))
        d.text((S(x + 31), S(73)), ch, font=tf, fill=FOREST, anchor="mm")
        x += 68
    mono = font("JetBrainsMono-SemiBold.ttf", S(21))
    E = CFG["edition"] if EDITIONS else None
    d.text((S(W - 44), S(74)), E["og_top"] if E else "NEWEST FIRST", font=mono, fill=FOREST, anchor="rm")
    # the index headline, as on the page: "AI news, the moment it lands."
    # once an edition exists the picture says what the page now is: the day's news in one place, not news as it lands
    d.text((S(48), S(150)), "The day's AI news," if E else "AI news,", font=font("SpaceGrotesk-Bold.ttf", S(104)), fill=FOREST)
    d.text((S(44), S(262)), E["og_line"] if E else "the moment it lands.", font=font("Fraunces-SemiBoldItalic.ttf", S(112)), fill=FOREST)
    d.text((S(50), S(440)), E["og_small"] if E else "THE HEADLINE · THE ONE NUMBER · THE FACTS · THE SOURCES", font=font("JetBrainsMono-SemiBold.ttf", S(22)), fill=FOREST)
    # brand strip with the real logo files
    d.rectangle((0, S(H - 104), S(W), S(H)), fill=FOREST)
    d.rectangle((0, S(H - 104), S(W), S(H - 98)), fill=ACID)
    img = img.resize((W, H), Image.LANCZOS)
    mark = logo("learn/logo_mark_white.png", 60)
    word = logo("learn/wordmark_white.png", 38)
    img.paste(mark, (44, H - 80), mark)
    img.paste(word, (44 + mark.width + 16, H - 69), word)
    d = ImageDraw.Draw(img)
    d.text((W - 44, H - 49), "ai-sustained.com/news", font=font("JetBrainsMono-SemiBold.ttf", 22), fill=ACID, anchor="rm")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "JPEG", quality=88, optimize=True)
    return True


# ---------------------------------------------------------------- discovery
def feed(stories):
    items = "\n".join(
        f"  <item>\n    <title>{esc(typo(s['title']))}</title>\n    <link>{HOST}{s['url']}</link>\n"
        f"    <guid isPermaLink=\"true\">{HOST}{s['url']}</guid>\n    <pubDate>{rfc822(s['published'])}</pubDate>\n"
        f"    <category>News</category>\n    <description>{esc(typo(s['description']))}</description>\n  </item>"
        for s in stories
    )
    # one item per daily edition (category Edition), so a feed reader or a poster can follow the edition alone
    eds = "\n".join(
        f"  <item>\n    <title>{esc(typo(CFG['edition']['feed_title'].replace('{date}', str(e['day'].day) + ' ' + e['day'].strftime('%b %Y'))))}</title>\n"
        f"    <link>{HOST}{e['url']}</link>\n    <guid isPermaLink=\"true\">{HOST}{e['url']}</guid>\n    <pubDate>{rfc822(e['published'])}</pubDate>\n"
        f"    <category>Edition</category>\n    <description>{esc(typo(' '.join(x['story']['title'] + '.' for x in e['items'])))}</description>\n  </item>"
        for e in EDITIONS[:14]
    )
    items = eds + ("\n" if eds and items else "") + items
    latest = max([s["updated"] or s["published"] for s in stories], default=datetime.datetime(2026, 1, 1, tzinfo=UTC))
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>AI Sustained News</title>
  <link>{HOST}/news/</link>
  <atom:link href="{HOST}/news/feed.xml" rel="self" type="application/rss+xml"/>
  <description>{esc(CFG["edition"]["feed_desc"]) if EDITIONS else "AI news from AI Sustained: the headline, the number that matters and the sources."}</description>
  <language>en-gb</language>
  <lastBuildDate>{rfc822(latest)}</lastBuildDate>
{items}
</channel>
</rss>
"""


def news_sitemap(stories, now):
    recent = [s for s in stories if now - s["published"] <= datetime.timedelta(hours=48)]
    rows = "\n".join(
        f"  <url>\n    <loc>{HOST}{s['url']}</loc>\n    <news:news>\n      <news:publication>\n"
        f"        <news:name>AI Sustained</news:name>\n        <news:language>en</news:language>\n      </news:publication>\n"
        f"      <news:publication_date>{iso(s['published'])}</news:publication_date>\n"
        f"      <news:title>{esc(typo(s['title']))}</news:title>\n    </news:news>\n  </url>"
        for s in recent
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
        'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n' + (rows + "\n" if rows else "") + "</urlset>\n"
    )


def update_sitemap(stories):
    text = read("sitemap.xml")
    wanted = [("/news/", "daily", "0.9", max((s["updated"] or s["published"] for s in stories), default=None))]
    wanted += [(s["url"], "weekly", "0.7", s["updated"] or s["published"]) for s in stories]
    wanted += [(e["url"], "monthly", "0.5", e["published"]) for e in EDITIONS]
    for url, freq, prio, when in wanted:
        loc = f"<loc>{HOST}{url}</loc>"
        day = (when or datetime.datetime.now(UTC)).strftime("%Y-%m-%d")
        entry = f"  <url>\n    {loc}\n    <lastmod>{day}</lastmod>\n    <changefreq>{freq}</changefreq>\n    <priority>{prio}</priority>\n  </url>\n"
        found = re.search(r"  <url>\s*" + re.escape(loc) + r"[\s\S]*?</url>\n", text)
        if not found:
            text = text.replace("</urlset>", entry + "</urlset>")
            continue
        # Keep an existing entry unless the story has changed since (build-discovery.py sets its own lastmod).
        had = re.search(r"<lastmod>([^<]+)</lastmod>", found.group(0))
        if not had or had.group(1) < day:
            text = text.replace(found.group(0), entry)
    return text


def update_llms(stories):
    text = re.sub(r"\n## (?:Breaking news|News)\n[\s\S]*?(?=\n## |\Z)", "\n", read("llms.txt")).rstrip("\n")
    lines = [
        "",
        "",
        "## News",
        f"Short, dated news entries: headline, key facts, why it matters and sources. Index: {HOST}/news/ . Feed: {HOST}/news/feed.xml",
    ]
    if EDITIONS:
        lines.append(f"{CFG['edition']['llms']} Newest edition: {HOST}{EDITIONS[0]['url']}")
    for s in stories:
        impact = f" {CFG['impact_label']}: {typo(s['impact'])}" if s["impact"] else ""
        auto = " (automated write-up, unedited)" if s["automated"] else ""
        lines.append(f"- [{typo(s['title'])}]({HOST}{s['url']}) ({uk_short(s['published'])}){auto}: {typo(s['description'])}{impact}")
    return text + "\n".join(lines) + "\n"


def update_search(stories):
    raw = read("search-index.json")
    data = json.loads(raw)
    pages = [p for p in data["pages"] if not p.get("url", "").startswith("/news/")]
    at = next((i for i, p in enumerate(pages) if p.get("type") == "Page"), len(pages))
    entries = [
        {
            "type": "Page",
            "ref": "News",
            "title": typo(s["title"]),
            "url": s["url"],
            "date": s["published"].strftime("%Y-%m-%d"),
            "summary": typo(s["description"]),
            "tags": " ".join(dict.fromkeys(("breaking news " + s["topic"] + " " + s["slug"].replace("-", " ")).lower().split())),
        }
        for s in stories
    ]
    data["pages"] = pages[:at] + entries + pages[at:]
    return json.dumps(data, indent=2, ensure_ascii=False) + ("\n" if raw.endswith("\n") else "")


# ----------------------------------------------------------------------- run
SITE_HEAD = site_head()


def i18n():
    """scripts/i18n.py as a module, or None where the site has no other language yet."""
    path = os.path.join("scripts", "i18n.py")
    if not (os.path.exists(path) and os.path.exists(os.path.join("i18n", "languages.json"))):
        return None
    import importlib.util
    spec = importlib.util.spec_from_file_location("ais_i18n", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build_language(lang, I18N, english):
    """The same pages in another language, written to <lang>/news/.

    Stories come from the English files with content/news/<lang>/<same name> laid over them, and the labels in
    config.json from scripts/news/config.<lang>.json, so everything this script works out from the words (the hero
    size, key widths, the long-headline class) is worked out from the translated words. The template's own fixed
    words are then translated by scripts/i18n.py from i18n/<lang>/labels/news.json, which also sets the links,
    hreflang and the language toggle. A story with no translation file has no page in that language: its card
    stays in English and links to the English story. `english` maps each page to its English HTML, for the check."""
    global LANG, CFG, TIMELINES
    keep, changed = (LANG, CFG, TIMELINES), []
    links = globals().get("TOPIC_LINKS") if callable(globals().get("list_topics")) else None   # set by the topic menu, where the build has one
    kept_links = set(links) if links is not None else None
    try:
        LANG = lang
        over = os.path.join(HERE, f"config.{lang}.json")
        if os.path.exists(over):
            CFG = lay(CFG, json.loads(read(over)))
        over = os.path.join(SRC, lang, "_timelines.yml")
        if os.path.exists(over):
            TIMELINES = lay(TIMELINES, yaml.safe_load(read(over)) or {})
        stories = load()
        if links is not None:
            # the topic menu and the topic links in a story's hero use this language's own topic names
            links.clear()
            menu = list_topics(stories)
            if len(menu) > 1:
                links.update(t for t, _ in menu)
        mine = [s for s in stories if s["translated"]]
        pages = {f"{OUT}/{s['slug']}/index.html": s for s in mine}
        done = set(I18N.pages(lang)) | set(pages) | {f"{OUT}/index.html"}
        labels = I18N.load_labels(lang, "news")
        made = [(page, tidy(story_page(s, stories))) for page, s in pages.items()] + [(f"{OUT}/index.html", tidy(index_page(stories)))]
        # words of stories that have no translation yet are English on purpose, so the check below leaves them alone
        waiting = {show(s[k]) for s in stories if not s["translated"] for k in ("title", "headline", "seo_title", "topic", "hero", "hero_label", "deck", "card_deck")}
        # an edition's summaries and the headlines in its links list are English too: the edition is not translated
        waiting |= {show(x["story"][k]) for e in EDITIONS for x in e["items"] for k in ("title", "headline")} | {inline(x["summary"]) for e in EDITIONS for x in e["items"]}
        waiting |= {show(x[k]) for e in EDITIONS for x in e["items"] + e["more"] for k in ("outlet", "title") if x.get(k)}
        waiting |= {"<i></i>" + x for x in waiting}
        waiting |= {show(x["name"]) for s in stories for x in s["sources"]} | {show(x["term"]) for s in stories for x in s["explain"]}   # names
        waiting |= {show(" ".join(c["text"] for c in s["audio"]["captions"])) for s in stories if s["audio"]}   # a recording's transcript stays in its own language
        same = []
        for page, text in made:
            text = I18N.generated_page(text, page, lang, done, labels)
            same += [x for x in I18N.same_words(english.get(page, ""), text, labels) if x not in same and x not in waiting]
            if write(os.path.join(lang, page), text):
                changed.append(os.path.join(lang, page))
        I18N.sitemap(lang, done | set(I18N.generated(lang)))
        HOME = load_home()
        if HOME:
            # this language's stories, kept for the home page's lead (main() calls it once the English lead is known)
            HOME_LANG[lang] = lambda choice, now, stories=stories, lang=lang: home_blocks(HOME, stories, lang, now, choice)
        for s in stories:
            if not s["translated"]:
                print(f"  note: {s['file']} has no {lang} translation ({SRC}/{lang}/{s['file']}), so its card stays in English", file=sys.stderr)
        for x in same:
            print(f"  note: {lang}: reads the same as the English, add it to i18n/{lang}/labels/news.json: {x[:90]}", file=sys.stderr)
    finally:
        LANG, CFG, TIMELINES = keep
        if links is not None:
            links.clear()
            links.update(kept_links)
    return changed


def load_relations(stories):
    """scripts/relations.py with this build's stories counted as published, or None where the site has no list."""
    path = os.path.join("scripts", "relations.py")
    if not os.path.exists(path):
        return None
    import importlib.util
    spec = importlib.util.spec_from_file_location("ais_relations", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    rel = mod.Relations(index=json.loads(update_search(stories))["pages"], made={s["url"] for s in stories})
    rel.report(sys.stderr)
    return rel


def load_home():
    """scripts/home.py: the home page's dated lead and its More Breaking list."""
    path = os.path.join("scripts", "home.py")
    if not os.path.exists(path):
        return None
    import importlib.util
    spec = importlib.util.spec_from_file_location("ais_home", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def home_blocks(HOME, stories, lang, now, choice=None):
    """(choice, blocks) for one language. English decides what leads; another language keeps that lead when the
    story has a translation, and otherwise leads with its own newest translated story or editorial."""
    issue_list = HOME.issues()
    # Since 29 Dec 2026 an editorial always leads the home page, with The Daily News in the tile beside it. A news
    # story, automated or not, never takes the first tile.
    if lang != "en":
        if not (choice and os.path.isfile(os.path.join(lang, choice["url"].strip("/"), "index.html"))):
            own = [p for p in issue_list if os.path.isfile(os.path.join(lang, p["url"].strip("/"), "index.html"))]
            choice = HOME.choose_front(now, issue_list=own)
    else:
        choice = HOME.choose_front(now, issue_list=issue_list)
    pair = None
    blocks = {"lead": HOME.front_block(choice, stories, lang, now, EDITIONS[0] if EDITIONS else None, issue_list),
              "more": HOME.front_more(stories, lang, now)}
    if choice is not None:
        choice = dict(choice, pair=pair["url"] if pair else None)
    return choice, blocks


def home_page(stories, langs, I18N):
    """Writes the home lead, More Breaking and the six editorial links. Returns the files it changed."""
    changed = []
    HOME = load_home()
    if HOME and os.path.exists("index.html") and "<!-- ais-home:lead:start -->" in read("index.html"):
        now = HOME.as_time(os.environ.get("AIS_NOW")) or datetime.datetime.now(UTC)   # AIS_NOW: a fixed time, for tests
        choice, en_blocks = home_blocks(HOME, stories, "en", now)
        blocks = {"en": en_blocks}
        for lang in langs:
            blocks[lang] = HOME_LANG.get(lang, lambda c, n: (c, {}))(choice, now)[1]
        if HOME.save(choice, blocks):
            changed.append(HOME.STATE)
        # the six editorial links leave out whatever leads, so they are written again here
        if write("index.html", HOME.place_grid(HOME.place(read("index.html"), en_blocks), HOME.grid())):
            changed.append("index.html")
        for lang in langs if I18N else []:
            if os.path.exists(I18N.cat_path(lang, "index.html")):
                before = read(os.path.join(lang, "index.html")) if os.path.exists(os.path.join(lang, "index.html")) else ""
                I18N.build(lang, only={"index.html"}, quiet=True)
                if read(os.path.join(lang, "index.html")) != before:
                    changed.append(os.path.join(lang, "index.html"))
    return changed


def main():
    global REL, SKIP
    stories = load()
    EDITIONS[:] = load_editions(stories)
    SKIP = 1
    if EDITIONS:   # the newest edition's stories are shown in full in the edition block, so the list below starts after them
        mine = {x["story"]["slug"] for x in EDITIONS[0]["items"]}
        TOP[:] = [s for s in [top_story(stories)] if s]
        mine |= {s["slug"] for s in TOP}
        SKIP = next((i for i, x in enumerate(stories) if x["slug"] not in mine), len(stories))
    REL = load_relations(stories)
    menu = list_topics(stories)
    if len(menu) > 1:
        TOPIC_LINKS.update(t for t, _ in menu)
    changed = []
    state_path = os.path.join(HERE, "og-state.json")
    state = json.loads(read(state_path)) if os.path.exists(state_path) else {}
    no_pillow = False
    index_img = os.path.join(OUT, "og.jpg")
    index_key = INDEX_IMAGE_KEY + ("-edition" if EDITIONS else "")
    if state.get("_index") != index_key or not os.path.exists(index_img):
        if index_image(index_img):
            state["_index"] = index_key
            changed.append(index_img)
    for s in stories:
        img = os.path.join(OUT, s["slug"], "og.jpg")
        if state.get(s["slug"]) != image_key(s) or not os.path.exists(img):
            if share_image(s, img):
                state[s["slug"]] = image_key(s)
                changed.append(img)
            else:
                no_pillow = True
        for name in [s["audio"]["file"] if s["audio"] else "", s["audio"]["cover"] if s["audio"] else "", s["image"]]:
            if name and copy_media(name, s["slug"]):
                changed.append(os.path.join(OUT, s["slug"], name))
    # other languages: a story with a translation file, and the index, get the hreflang links and the language toggle
    I18N = i18n()
    langs = [l for l in (I18N.LANGS["languages"] if I18N else {}) if os.path.isdir(os.path.join(SRC, l))]
    english = {}

    def page_of(page, text, has):
        english[page] = I18N.english(text, page, has) if has else text
        return english[page]

    for s in stories:
        has = [l for l in langs if os.path.isfile(os.path.join(SRC, l, s["file"]))]
        if write(os.path.join(OUT, s["slug"], "index.html"), page_of(f"{OUT}/{s['slug']}/index.html", tidy(story_page(s, stories)), has)):
            changed.append(os.path.join(OUT, s["slug"], "index.html"))
    for n, ed in enumerate(reversed(EDITIONS), 1):
        if write(os.path.join(OUT, "daily", ed["key"], "index.html"), page_of(f"{OUT}/daily/{ed['key']}/index.html", tidy(edition_page(ed, n)), [])):
            changed.append(os.path.join(OUT, "daily", ed["key"], "index.html"))
    outputs = [
        (os.path.join(OUT, "index.html"), page_of(f"{OUT}/index.html", tidy(index_page(stories)), langs)),
        (os.path.join(OUT, "feed.xml"), feed(stories)),
        ("news-sitemap.xml", news_sitemap(stories, datetime.datetime.now(UTC))),
        ("sitemap.xml", update_sitemap(stories)),
        ("llms.txt", update_llms(stories)),
        ("search-index.json", update_search(stories)),
        (state_path, json.dumps(state, indent=2, sort_keys=True) + "\n"),
    ]
    for path, text in outputs:
        if write(path, text):
            changed.append(path)
    for lang in langs:
        changed += build_language(lang, I18N, english)
    # the home page's lead and More Breaking list, chosen from what is published now (scripts/home.py)
    try:
        changed += home_page(stories, langs, I18N)
    except Exception as e:   # the home lead must never stop the news pages being written
        print(f"  note: the home page lead was not updated ({type(e).__name__}: {e})", file=sys.stderr)
    print(f"{len(stories)} stories, {len(EDITIONS)} daily editions; {len(changed)} files written")
    for path in changed:
        print("  ", path)
    if no_pillow:
        print("  Pillow is not installed, so share images were not made (pip install pillow).")
    # Stories that no longer have a source file are reported, never deleted.
    live = {s["slug"] for s in stories}
    if os.path.isdir(OUT):
        for name in sorted(os.listdir(OUT)):
            if os.path.isdir(os.path.join(OUT, name)) and name not in live and name != "daily":
                print(f"  note: news/{name}/ has no story file in {SRC}/ (left in place)")


if __name__ == "__main__":
    main()
