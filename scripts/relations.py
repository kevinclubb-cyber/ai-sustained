#!/usr/bin/env python3
"""Connected pieces: one hand-kept list, both directions built from it.

content/relations.json holds the links an editor has chosen between two pieces
of the site's own coverage. One record makes the link on both pages, so the two
ends can never disagree. build-discovery.py (articles, case studies, films) and
build-news.py (Breaking stories) both read it through this module.

Three kinds of record:

  follow-up  an earlier piece and a later one on the same question. The earlier
             page asks what happened next, the later page points back, and a
             raised date key turns over a paper tab: Then, Later, Still open.
  film       a short film that stages a scenario, and the editorial with the
             evidence. The editorial offers the film, the film page the evidence.
  receipt    a case study and its dated receipt on the Reader Ledger.

Rules the build enforces:

  * Only a record with "reviewed": true reaches a public page. Everything in a
    record is an editorial judgement, so a person signs it off first.
    AIS_RELATIONS_PREVIEW=1 builds the unreviewed ones too, for a local preview:
    never commit pages built that way.
  * Titles and dates are never typed here. They come from search-index.json,
    which lists only published pages, so a draft, future or withdrawn piece
    cannot be linked. The gap in days is counted between calendar dates.
  * A reviewed record that points at a missing page, at itself, the wrong way
    round in time, or that gives a page a second link of the same kind, stops
    the build. So does a translation block with a label missing.
  * A record never claims that an earlier piece was proved right. It links two
    pieces and says what is still open.

Labels for another language go in a block named after it ("es": {...}) with the
same label names. Without one the translated pages keep the English labels.

The neutral games line ("allowGame": true) links the Daily block only. It never
names a game or an edition, so it cannot give away a puzzle.
"""
import datetime
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = os.path.join(ROOT, "content", "relations.json")
PREVIEW = os.environ.get("AIS_RELATIONS_PREVIEW") == "1"

MONTHS = {
    "en": "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(),
    "es": "ene feb mar abr may jun jul ago sept oct nov dic".split(),
}
WORDS = {
    "en": {
        "next": "What happened next", "back": "Where this started", "hint": "Press the date",
        "then": "Then", "later": "Later", "open": "Still open",
        "days_later": "{n} days later", "day_later": "The next day", "same_later": "Later that day",
        "days_back": "Go back {n} days", "day_back": "Go back a day", "same_back": "Earlier that day",
        "film_k": "The scenario, on film", "evidence_k": "The evidence behind the film",
        "receipt_k": "Reader Ledger", "receipt_key": "Pull the receipt", "receipt_no": "Receipt No. {n}",
        "reported": "Reader-reported", "filed": "Filed {date}", "saved": "{mins} minutes {cadence}",
        "ledger_go": "See it on the Reader Ledger",
        "game": 'Two minutes spare? <a href="/#daily">Today\'s daily games</a>.',
        "Breaking": "Breaking", "Watch": "Short film", "english": "in English",
        "cadence": {"per day": "per day", "per week": "per week", "per month": "per month", "one-off": "one-off"},
    },
    "es": {
        "next": "Qué pasó después", "back": "De dónde viene esto", "hint": "Pulsa la fecha",
        "then": "Entonces", "later": "Después", "open": "Sigue abierto",
        "days_later": "{n} días después", "day_later": "Al día siguiente", "same_later": "Ese mismo día, más tarde",
        "days_back": "Vuelve {n} días atrás", "day_back": "Vuelve un día atrás", "same_back": "Ese mismo día, antes",
        "film_k": "El escenario, en película", "evidence_k": "Las pruebas tras la película",
        "receipt_k": "Reader Ledger", "receipt_key": "Saca el recibo", "receipt_no": "Recibo n.º {n}",
        "reported": "Dato aportado por un lector", "filed": "Registrado el {date}", "saved": "{mins} minutos {cadence}",
        "ledger_go": "Verlo en el Reader Ledger",
        "game": '¿Tienes dos minutos? <a href="/#daily">Los juegos de hoy</a>.',
        "Breaking": "Última hora", "Watch": "Película corta", "english": "en inglés",
        "cadence": {"per day": "al día", "per week": "a la semana", "per month": "al mes", "one-off": "una sola vez"},
    },
}
START, END = "<!-- ais-rel:start -->", "<!-- ais-rel:end -->"
MARKED = re.compile(r"\n?<!-- ais-rel:start -->[\s\S]*?<!-- ais-rel:end -->")
FOLLOW_LABELS = ("forwardLabel", "backLabel", "thenText", "laterText", "openText")
FILM_LABELS = ("filmLabel", "evidenceLabel")

# One style block, carried inside the first block on a page. Literal colours:
# two older article templates define no custom properties. The Breaking pages
# use the --news variant (pastel card, forest ink); everything else is the
# Forest and Acid card.
CSS = (
    ".ais-rel{box-sizing:border-box;clear:both;margin:36px 0 22px;padding:20px 22px 22px;border-radius:10px;text-align:left;"
    "background:#143326;border:1px solid rgba(242,236,217,.18);color:#F2ECD9;position:relative}"
    ".ais-rel *{box-sizing:border-box}"
    ".ais-rel-k{margin:0 0 14px;font:600 11px/1.4 'JetBrains Mono',monospace;letter-spacing:.18em;text-transform:uppercase;color:#E8FF3A}"
    ".ais-rel-flip{margin:0 0 16px}"
    ".ais-rel-flip summary{display:inline-flex;align-items:center;gap:14px;list-style:none;cursor:pointer;"
    "-webkit-tap-highlight-color:transparent;user-select:none;min-height:54px;flex-wrap:wrap;row-gap:6px}"
    ".ais-rel-flip summary::-webkit-details-marker{display:none}"
    ".ais-rel-key{position:relative;display:inline-block;padding:0 0 7px}"
    ".ais-rel-key::before{content:'';position:absolute;inset:7px 0 0;border-radius:12px;"
    "background:linear-gradient(180deg,#9DB324,#6E7F14);box-shadow:0 10px 20px -8px rgba(0,0,0,.55)}"
    ".ais-rel-n{position:relative;display:block;padding:11px 18px 12px;border-radius:12px;color:#0A0F0C;"
    "font:700 16px/1.2 'Space Grotesk',system-ui,sans-serif;letter-spacing:.01em;white-space:nowrap;"
    "background:linear-gradient(180deg,#F4FF7A,#E8FF3A 42%,#CFE62E);"
    "box-shadow:inset 0 2px 1px rgba(255,255,255,.65),inset 0 -3px 4px rgba(110,127,20,.55);"
    "transition:transform .09s cubic-bezier(.4,0,.6,1)}"
    ".ais-rel-flip summary:active .ais-rel-n,.ais-rel-flip[open] .ais-rel-n{transform:translateY(5px)}"
    ".ais-rel-flip summary:focus-visible{outline:none}"
    ".ais-rel-flip summary:focus-visible .ais-rel-n{outline:2px solid #F2ECD9;outline-offset:3px}"
    ".ais-rel-hint{font:500 11px/1.4 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:rgba(242,236,217,.62)}"
    ".ais-rel-flip[open] .ais-rel-hint{visibility:hidden}"
    ".ais-rel-tab{margin:14px 0 0;padding:16px 18px 6px;border-radius:3px 3px 8px 8px;background:#F2ECD9;color:#0A0F0C;"
    "border-top:3px dashed rgba(10,15,12,.28);box-shadow:0 14px 26px -16px rgba(0,0,0,.7);transform-origin:50% 0}"
    ".ais-rel-flip[open] .ais-rel-tab{animation:aisRelTurn .5s cubic-bezier(.2,.8,.2,1) both}"
    "@keyframes aisRelTurn{from{opacity:0;transform:perspective(700px) rotateX(-88deg)}to{opacity:1;transform:none}}"
    ".ais-rel-tab div{margin:0 0 12px}"
    ".ais-rel-tab dt{font:600 10.5px/1.4 'JetBrains Mono',monospace;letter-spacing:.16em;text-transform:uppercase;color:#1B4332;margin:0 0 3px}"
    ".ais-rel-tab dd{margin:0;font:400 15px/1.5 'Inter',system-ui,sans-serif;color:#0A0F0C}"
    ".ais-rel-go{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:16px;row-gap:6px;align-items:center;"
    "padding:14px 16px;border-radius:8px;background:rgba(242,236,217,.06);border:1px solid rgba(242,236,217,.18);"
    "border-left:4px solid #E8FF3A;color:#F2ECD9;text-decoration:none;transition:border-color .15s,transform .15s}"
    ".ais-rel-go:hover,.ais-rel-go:focus-visible{border-color:#E8FF3A;transform:translateY(-2px)}"
    ".ais-rel-go:focus-visible{outline:2px solid #E8FF3A;outline-offset:3px}"
    ".ais-rel-q{grid-column:1;font:600 20px/1.25 'Fraunces',Georgia,serif;color:#F2ECD9;overflow-wrap:break-word}"
    ".ais-rel-m{grid-column:1;font:500 11px/1.5 'JetBrains Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:rgba(242,236,217,.7)}"
    ".ais-rel-t{grid-column:1;font:400 14px/1.5 'Inter',system-ui,sans-serif;color:#D8F3DC}"
    ".ais-rel-arrow{grid-column:2;grid-row:1/span 3;font:600 24px/1 'Space Grotesk',system-ui,sans-serif;color:#E8FF3A}"
    ".ais-rel-game{margin:14px 0 0;font:400 13px/1.5 'Inter',system-ui,sans-serif;color:rgba(242,236,217,.75)}"
    ".ais-rel-game a{color:#E8FF3A}"
    ".ais-rel-big{font:700 30px/1.1 'Fraunces',Georgia,serif;color:#0A0F0C;margin:0 0 4px}"
    # Breaking pages: pastel card, forest ink
    ".ais-rel--news{background:rgba(255,255,255,.72);border:1px solid rgba(27,67,50,.14);color:#1B4332;"
    "box-shadow:0 18px 40px -26px rgba(27,67,50,.45);margin:26px 0}"
    ".ais-rel--news .ais-rel-k{color:#1B4332}"
    ".ais-rel--news .ais-rel-hint{color:rgba(27,67,50,.7)}"
    ".ais-rel--news .ais-rel-key::before{box-shadow:0 10px 18px -10px rgba(110,127,20,.7)}"
    ".ais-rel--news .ais-rel-flip summary:focus-visible .ais-rel-n{outline-color:#1B4332}"
    ".ais-rel--news .ais-rel-tab{background:#FFFDF4;box-shadow:0 14px 26px -18px rgba(27,67,50,.5);border-top-color:rgba(27,67,50,.3)}"
    ".ais-rel--news .ais-rel-go{background:#fff;border-color:rgba(27,67,50,.16);border-left-color:#CFE62E;color:#1B4332}"
    ".ais-rel--news .ais-rel-go:hover,.ais-rel--news .ais-rel-go:focus-visible{border-color:#1B4332}"
    ".ais-rel--news .ais-rel-go:focus-visible{outline-color:#1B4332}"
    ".ais-rel--news .ais-rel-q{color:#1B4332;font-family:'Space Grotesk',system-ui,sans-serif;font-weight:700}"
    ".ais-rel--news .ais-rel-m{color:rgba(27,67,50,.72)}.ais-rel--news .ais-rel-t{color:#33503f}"
    ".ais-rel--news .ais-rel-arrow{color:#1B4332}"
    ".ais-rel--news .ais-rel-game{color:#33503f}.ais-rel--news .ais-rel-game a{color:#1B4332}"
    "@media(max-width:640px){.ais-rel{padding:16px 16px 18px;margin:28px 0 18px}.ais-rel-q{font-size:18px}"
    ".ais-rel-go{padding:12px 12px 12px 14px;column-gap:10px}.ais-rel-hint{letter-spacing:.08em}}"
    "@media(prefers-reduced-motion:reduce){.ais-rel-flip[open] .ais-rel-tab{animation:none}"
    ".ais-rel-n,.ais-rel-go{transition:none}.ais-rel-go:hover,.ais-rel-go:focus-visible{transform:none}}"
    "@media print{.ais-rel{background:none;color:#000;border-color:#000}.ais-rel-flip:not([open])>.ais-rel-tab{display:block}}"
)


def esc(text):
    return html.escape(html.unescape(str(text)), quote=True)


def _read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


def nice_date(iso, lang="en"):
    d = datetime.date.fromisoformat(iso)
    return f"{d.day} {MONTHS.get(lang, MONTHS['en'])[d.month - 1]} {d.year}"


class Relations:
    """The checked list. `problems` holds what would stop a public build; `notes` what is only worth saying."""

    def __init__(self, index=None, today=None, preview=None, receipts=None, made=()):
        self.made = set(made)   # pages this build is about to write, so not yet on disk
        self.preview = PREVIEW if preview is None else preview
        self.today = today or datetime.date.today().isoformat()
        pages = index if index is not None else json.loads(_read("search-index.json"))["pages"]
        self.index = {p["url"]: p for p in pages if p.get("date")}
        self.receipts = receipts
        self.problems, self.notes = [], []
        raw = json.loads(_read("content/relations.json")) if os.path.exists(FILE) else {"relations": []}
        self.records = []
        seen_ids, taken = set(), {}
        for r in raw.get("relations", []):
            rid = r.get("id") or "(no id)"
            live = bool(r.get("reviewed"))
            if not live and not self.preview:
                self.notes.append(f"{rid}: not reviewed, so not on any page")
                continue
            errs = self._check(r)
            if rid in seen_ids:
                errs.append("the id is used twice")
            seen_ids.add(rid)
            for page, role in self._roles(r):
                if (page, role) in taken:
                    errs.append(f"{page} already has a link of this kind from {taken[(page, role)]}")
                taken.setdefault((page, role), rid)
            if errs:
                (self.problems if live else self.notes).append(f"{rid}: " + "; ".join(errs))
                continue
            self.records.append(r)

    # ---- checking
    def _page(self, url, errs, what):
        p = self.index.get(url)
        if not p:
            errs.append(f"{what} {url!r} is not a published page in search-index.json")
        elif p["date"] > self.today:
            errs.append(f"{what} {url} is dated in the future")
        elif url not in self.made and not os.path.exists(os.path.join(ROOT, url.strip("/"), "index.html")):
            errs.append(f"{what} {url} has no page file")
        return p

    def _labels(self, r, names, errs):
        for n in names:
            if not str(r.get(n, "")).strip():
                errs.append(f"label {n} is missing")
        for lang in MONTHS:
            if lang != "en" and isinstance(r.get(lang), dict):
                for n in names:
                    if not str(r[lang].get(n, "")).strip():
                        errs.append(f"{lang} label {n} is missing")

    def _check(self, r):
        errs, kind = [], r.get("kind", "follow-up")
        if kind == "follow-up":
            a, b = r.get("earlier", ""), r.get("later", "")
            pa, pb = self._page(a, errs, "earlier"), self._page(b, errs, "later")
            if a == b:
                errs.append("a page cannot follow itself")
            elif pa and pb and pa["date"] > pb["date"]:
                errs.append(f"earlier ({pa['date']}) is dated after later ({pb['date']})")
            self._labels(r, FOLLOW_LABELS, errs)
        elif kind == "film":
            a, b = r.get("film", ""), r.get("evidence", "")
            self._page(a, errs, "film"), self._page(b, errs, "evidence")
            if a == b:
                errs.append("a page cannot link itself")
            self._labels(r, FILM_LABELS, errs)
        elif kind == "receipt":
            self._page(r.get("page", ""), errs, "page")
            if self.receipt(r.get("receipt")) is None:
                errs.append(f"receipt {r.get('receipt')!r} is not on the Ledger")
        else:
            errs.append(f"unknown kind {kind!r}")
        return errs

    @staticmethod
    def _roles(r):
        kind = r.get("kind", "follow-up")
        if kind == "follow-up":
            return [(r.get("earlier"), "next"), (r.get("later"), "back")]
        if kind == "film":
            return [(r.get("film"), "evidence"), (r.get("evidence"), "film")]
        return [(r.get("page"), "receipt")]

    def receipt(self, rid):
        if self.receipts is None:
            self.receipts = json.loads(_read("ledger/receipts.json")).get("entries", [])
        return next((e for e in self.receipts if e.get("id") == rid), None)

    # ---- what a page gets
    def targets(self, url):
        """Site pages this page's blocks link to (so Read next and Keep reading can leave them out)."""
        out = []
        for r in self.records:
            for page, _role in self._roles(r):
                if page == url:
                    out += [p for p, _ in self._roles(r) if p and p != url]
        return out

    def pages(self):
        return sorted({p for r in self.records for p, _ in self._roles(r) if p})

    def block(self, url, lang="en", news=False, first=True):
        """The markup for one page, or "" when no reviewed record names it."""
        parts = []
        for r in self.records:
            kind = r.get("kind", "follow-up")
            if kind == "follow-up" and url in (r["earlier"], r["later"]):
                parts.append(self._follow(r, url, lang, news))
            elif kind == "film" and url in (r["film"], r["evidence"]):
                parts.append(self._film(r, url, lang, news))
            elif kind == "receipt" and url == r["page"]:
                parts.append(self._receipt(r, lang, news))
        if not parts:
            return ""
        style = f"<style>{CSS}</style>\n" if first else ""
        return style + "\n".join(parts)

    def marked(self, url, lang="en", news=False):
        """The block between its markers, ready to drop into a page ("" when there is none)."""
        b = self.block(url, lang, news)
        return f"{START}\n{b}\n{END}" if b else ""

    def _words(self, lang):
        return WORDS.get(lang, WORDS["en"])

    def _label(self, r, name, lang):
        over = r.get(lang) if lang != "en" else None
        return (over or {}).get(name) or r[name]

    def _meta(self, url, lang):
        """Section and date of a target page, from its published record."""
        p, w = self.index[url], self._words(lang)
        ref = w.get(p.get("ref"), p.get("ref", "")) if p.get("type") == "Page" else p.get("ref", "")
        return f"{esc(ref)} &middot; {nice_date(p['date'], lang)}"

    def _title(self, url, lang):
        """The target's own title: translated where a translated page exists, otherwise the English one, marked."""
        p = self.index[url]
        if lang == "en":
            return esc(p["title"])
        path = os.path.join(ROOT, lang, url.strip("/"), "index.html")
        if os.path.exists(path):
            m = re.search(r"<h1\b[^>]*>([\s\S]*?)</h1>", open(path, encoding="utf-8").read())
            text = " ".join(re.sub(r"<[^>]+>", "", m.group(1)).replace("&nbsp;", " ").split()) if m else ""
            if text:
                return esc(text)
        return f'<span lang="en">{esc(p["title"])}</span> ({self._words(lang)["english"]})'

    def _go(self, url, question, lang, extra=""):
        return (
            f'  <a class="ais-rel-go" href="{url}"{extra}>'
            f'<span class="ais-rel-q">{esc(question)}</span>'
            f'<span class="ais-rel-m">{self._meta(url, lang)}</span>'
            f'<span class="ais-rel-t">{self._title(url, lang)}</span>'
            f'<span class="ais-rel-arrow" aria-hidden="true">&rarr;</span></a>'
        )

    def _game(self, r, lang):
        return f'\n  <p class="ais-rel-game">{self._words(lang)["game"]}</p>' if r.get("allowGame") else ""

    def _open(self, r, role, label, news):
        cls = "ais-rel ais-rel--news" if news else "ais-rel"
        return f'<aside class="{cls}" data-rel="{esc(r["id"])}" data-rel-role="{role}" aria-label="{esc(label)}">'

    def _follow(self, r, url, lang, news):
        w = self._words(lang)
        a, b = self.index[r["earlier"]], self.index[r["later"]]
        n = (datetime.date.fromisoformat(b["date"]) - datetime.date.fromisoformat(a["date"])).days
        forward = url == r["earlier"]
        if forward:
            key = w["same_later"] if n == 0 else w["day_later"] if n == 1 else w["days_later"].format(n=n)
            kick, target, q = w["next"], r["later"], self._label(r, "forwardLabel", lang)
        else:
            key = w["same_back"] if n == 0 else w["day_back"] if n == 1 else w["days_back"].format(n=n)
            kick, target, q = w["back"], r["earlier"], self._label(r, "backLabel", lang)
        rows = (
            (f'{w["then"]} &middot; {nice_date(a["date"], lang)}', self._label(r, "thenText", lang)),
            (f'{w["later"]} &middot; {nice_date(b["date"], lang)}', self._label(r, "laterText", lang)),
            (w["open"], self._label(r, "openText", lang)),
        )
        tab = "".join(f"<div><dt>{dt}</dt><dd>{esc(dd)}</dd></div>" for dt, dd in rows)
        return (
            f'{self._open(r, "next" if forward else "back", kick, news)}\n'
            f'  <p class="ais-rel-k">{w[("next" if forward else "back")]}</p>\n'
            f'  <details class="ais-rel-flip">\n'
            f'    <summary><span class="ais-rel-key"><span class="ais-rel-n">{esc(key)}</span></span>'
            f'<span class="ais-rel-hint">{w["hint"]}</span></summary>\n'
            f'    <dl class="ais-rel-tab">{tab}</dl>\n  </details>\n'
            f"{self._go(target, q, lang)}{self._game(r, lang)}\n</aside>"
        )

    def _film(self, r, url, lang, news):
        w = self._words(lang)
        on_film = url == r["film"]
        kick = w["evidence_k"] if on_film else w["film_k"]
        target = r["evidence"] if on_film else r["film"]
        q = self._label(r, "evidenceLabel" if on_film else "filmLabel", lang)
        return (
            f'{self._open(r, "evidence" if on_film else "film", kick, news)}\n'
            f'  <p class="ais-rel-k">{kick}</p>\n{self._go(target, q, lang)}\n</aside>'
        )

    def _receipt(self, r, lang, news):
        w, e = self._words(lang), self.receipt(r["receipt"])
        no = w["receipt_no"].format(n=str(e["id"]).zfill(3))
        cadence = w["cadence"].get(e["cadence"], e["cadence"])
        saved = w["saved"].format(mins=e["minutes"], cadence=cadence)
        return (
            f'{self._open(r, "receipt", w["receipt_k"], news)}\n'
            f'  <p class="ais-rel-k">{w["receipt_k"]} &middot; {no}</p>\n'
            f'  <details class="ais-rel-flip">\n'
            f'    <summary><span class="ais-rel-key"><span class="ais-rel-n">{w["receipt_key"]}</span></span>'
            f'<span class="ais-rel-hint">{w["filed"].format(date=nice_date(e["date"], lang))}</span></summary>\n'
            f'    <dl class="ais-rel-tab"><div><dt>{w["reported"]}</dt><dd><span class="ais-rel-big">{esc(saved)}</span></dd></div>'
            f'<div><dt>{w["filed"].format(date=nice_date(e["date"], lang))}</dt><dd>{esc(e["task"])}</dd></div></dl>\n'
            f"  </details>\n"
            f'  <a class="ais-rel-go" href="/ledger/#receipt-{e["id"]}"><span class="ais-rel-q">{w["ledger_go"]}</span>'
            f'<span class="ais-rel-m">{no} &middot; {nice_date(e["date"], lang)}</span>'
            f'<span class="ais-rel-arrow" aria-hidden="true">&rarr;</span></a>\n</aside>'
        )

    def report(self, out):
        for n in self.notes:
            print("  relations note:", n, file=out)
        if self.problems:
            raise SystemExit("content/relations.json: " + " | ".join(self.problems))


if __name__ == "__main__":
    import sys

    rel = Relations()
    rel.report(sys.stderr)
    print(f"{len(rel.records)} relation(s) on {len(rel.pages())} page(s){' (preview: unreviewed included)' if rel.preview else ''}")
