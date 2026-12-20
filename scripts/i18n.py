#!/usr/bin/env python3
"""Build translated copies of pages under /<lang>/ (first language: es).

No build step on the site: this writes plain static files that are committed,
the same way build-discovery.py does.

  python3 -I scripts/i18n.py extract es index.html   # write/refresh i18n/es/<page>.json
  python3 -I scripts/i18n.py build es                # write /es/... for every catalogue
  python3 -I scripts/i18n.py check es                # list untranslated or stale units

A catalogue is i18n/<lang>/<page path with / as __>.json:
  {"page": "index.html", "units": [{"id","kind","src","tr"}], "script": [{"find","replace"}]}
Units are keyed by a hash of the English source, so an English edit shows up as
"stale" in check rather than silently shipping old Spanish.
A section that a build script writes (the Breaking pages, by build-news.py) is
translated at the source instead: that script builds /<lang>/... from translated
content and calls generated_page() here for the template's fixed words, the
links and the language toggle. languages.json lists those folders under "generated".
A connected-pieces block (<!-- ais-rel:start/end -->, scripts/relations.py) is not
translated unit by unit either: it is lifted out of the English page and built again
in the page's language from content/relations.json, which holds its labels.
See i18n/README.md.
"""
import sys, os, re, json, hashlib, subprocess
from urllib.parse import quote
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://ai-sustained.com"
LANGS = json.load(open(os.path.join(ROOT, "i18n", "languages.json")))
VOID = {"area","base","br","col","embed","hr","img","input","link","meta","source","track","wbr"}
SKIP = {"script","style","svg","code","pre","noscript","template"}
INLINE = {"a","abbr","b","bdi","bdo","br","cite","code","data","dfn","em","i","kbd","mark","q","s","samp",
          "small","span","strong","sub","sup","time","u","var","wbr","img","svg"}
ATTRS = ("alt","title","aria-label","placeholder","aria-roledescription","data-label")
META = {"description","twitter:title","twitter:description","twitter:image:alt",
        "og:title","og:description","og:image:alt","og:site_name"}

REL_HOLD = "<!-- ais-rel -->"
_rel = []
def relations():
    """scripts/relations.py, loaded when a page first needs it."""
    if not _rel:
        import importlib.util
        spec = importlib.util.spec_from_file_location("relations", os.path.join(ROOT, "scripts", "relations.py"))
        mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
        _rel.extend([mod, mod.Relations()])
    return _rel

_nav = []
_home = []
def navmod():
    """scripts/nav.py: the site navigation, which carries its own words for each language."""
    if not _nav:
        import importlib.util
        spec = importlib.util.spec_from_file_location("nav", os.path.join(ROOT, "scripts", "nav.py"))
        mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
        _nav.append(mod)
    return _nav[0]

def homemod():
    """scripts/home.py: the home page's lead and More Breaking list, kept per language in data/home-lead.json."""
    if not _home:
        import importlib.util
        spec = importlib.util.spec_from_file_location("home", os.path.join(ROOT, "scripts", "home.py"))
        mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
        _home.append(mod)
    return _home[0]

def without_rel(src):
    """The page with any connected-pieces, navigation or home-lead block swapped for a placeholder, so its words are not units."""
    if "<!-- ais-nav:" in src: src = navmod().hold(src)
    if "<!-- ais-home:" in src: src = homemod().hold(src)
    return relations()[0].MARKED.sub("\n" + REL_HOLD, src) if "<!-- ais-rel:start -->" in src else src

def with_rel(html, page, lang):
    if "<!-- ais-nav:" in html: html = navmod().unhold(html, url_of(page), lang)
    if "<!-- ais-home:" in html: html = homemod().unhold(html, lang)
    if REL_HOLD not in html: return html
    return html.replace(REL_HOLD, relations()[1].marked(url_of(page), lang), 1)

def uid(kind, src):
    return hashlib.sha1((kind + "\0" + src).encode()).hexdigest()[:10]

class Scan(HTMLParser):
    """Finds translation units with exact source offsets (the source is never re-serialised)."""
    def __init__(self, src):
        super().__init__(convert_charrefs=False)
        self.src = src
        self.lines = [0]
        for m in re.finditer("\n", src): self.lines.append(m.end())
        self.stack = []      # [tag, inner_start, has_text, has_block_child, attrs]
        self.units = []      # (start, end, kind)
        self.skip = 0
        self.feed(src); self.close()
    def off(self):
        l, c = self.getpos(); return self.lines[l-1] + c
    def handle_starttag(self, tag, attrs):
        o = self.off(); raw = self.get_starttag_text(); d = dict(attrs)
        if not self.skip and d.get("translate") != "no":
            self.attr_units(tag, d, o, raw)
        if tag in VOID or raw.endswith("/>") and tag not in ("a","div","span","p"):
            return
        if tag not in INLINE and self.stack: self.stack[-1][3] = True
        self.stack.append([tag, o + len(raw), False, False, d])
        if tag in SKIP or d.get("translate") == "no": self.skip += 1
    def handle_startendtag(self, tag, attrs):
        if not self.skip: self.attr_units(tag, dict(attrs), self.off(), self.get_starttag_text())
    def attr_units(self, tag, d, o, raw):
        for m in re.finditer(r'([\w:-]+)\s*=\s*("([^"]*)"|\'([^\']*)\')', raw):
            name = m.group(1).lower(); val = m.group(3) if m.group(3) is not None else m.group(4)
            vstart = o + m.start(2) + 1
            if not val.strip(): continue
            if name in ATTRS and re.search(r"[A-Za-z]{2}", val):
                self.units.append((vstart, vstart + len(val), "attr:" + name))
            if tag == "meta" and name == "content" and (d.get("name") in META or d.get("property") in META):
                self.units.append((vstart, vstart + len(val), "meta"))
    def handle_endtag(self, tag):
        o = self.off()
        idx = next((i for i in range(len(self.stack)-1, -1, -1) if self.stack[i][0] == tag), None)
        if idx is None: return
        while len(self.stack) > idx:
            t, start, has_text, has_block, d = self.stack.pop()
            if t in SKIP or d.get("translate") == "no": self.skip -= 1
            end = o if t == tag else None
            closed = t == tag
            if has_text and closed and not self.skip and t not in SKIP and d.get("translate") != "no":
                # this element is a unit; inline parents that also hold text swallow it below
                self.units.append((start, o, "text"))
            if self.stack and t in INLINE and (has_text or has_block):
                pass
    def handle_data(self, data):
        if self.skip or not self.stack: return
        if re.fullmatch(r"\s*(?:__[A-Z0-9_]+__\s*)+", data): return   # a slot the page's own script fills, not words
        if re.search(r"[^\W\d_]", data):
            self.stack[-1][2] = True
    def handle_entityref(self, name): pass
    def handle_charref(self, name): pass

SCRIPT = re.compile(r"<script(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>(.*?)</script>", re.S | re.I)
LITERAL = re.compile(r"`((?:[^`\\]|\\.)*)`", re.S)

def script_html(src):
    """HTML that a page keeps in JavaScript template literals (an article's other reading depths):
    the (start, end) of each. Only literals that are markup from end to end and take no ${...} values."""
    for m in SCRIPT.finditer(src):
        for t in LITERAL.finditer(m.group(1)):
            body = t.group(1)
            if re.match(r"\s*<[a-z]", body) and re.search(r">\s*$", body) and "${" not in body \
               and re.search(r"<(p|h[1-6]|section|li|blockquote|figure)\b", body):
                yield m.start(1) + t.start(1), m.start(1) + t.end(1)

def units_of(src, deep=False):
    """The page's translation units. deep (a catalogue's "script_html": true) adds the text of markup held in scripts."""
    out = _units(src)
    if deep:
        for a, b in script_html(src):
            out += [(a + s, a + e, k) for s, e, k in _units(src[a:b])]
    return sorted(out)

def _units(src):
    raw = Scan(src).units
    text = sorted([u for u in raw if u[2] == "text"], key=lambda u: (u[0], -u[1]))
    keep = []; last_end = -1
    for u in text:                      # outermost element with its own text wins
        if u[0] >= last_end:
            keep.append(u); last_end = u[1]
    inside = lambda a: any(k[0] <= a[0] and a[1] <= k[1] for k in keep)
    attrs = [u for u in raw if u[2] != "text" and not inside(u)]
    out = sorted(keep + attrs)
    return [(s, e, k) for s, e, k in out if src[s:e].strip()]

def cat_path(lang, page):
    return os.path.join(ROOT, "i18n", lang, page.replace("/", "__") + ".json")

def load_tm(lang):
    tm = {}
    d = os.path.join(ROOT, "i18n", lang)
    for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if f.endswith(".json"):
            for u in json.load(open(os.path.join(d, f))).get("units", []):
                if u.get("tr"): tm.setdefault(u["id"], u["tr"])
    return tm

def extract(lang, page):
    src = without_rel(open(os.path.join(ROOT, page), encoding="utf-8").read())
    p = cat_path(lang, page)
    old = json.load(open(p)) if os.path.exists(p) else {"script": []}
    deep = bool(old.get("script_html"))
    tm = load_tm(lang); seen = set(); units = []
    title = re.search(r"<title>(.*?)</title>", src, re.S)
    found = [("title", title.group(1))] if title else []
    found += [(k, src[s:e]) for s, e, k in units_of(src, deep)]
    for kind, text in found:
        i = uid(kind, text.strip())
        if i in seen: continue
        seen.add(i)
        units.append({"id": i, "kind": kind, "src": text.strip(), "tr": tm.get(i, "")})
    os.makedirs(os.path.dirname(p), exist_ok=True)
    cat = {"page": page, "units": units, "script": old.get("script", [])}
    if deep: cat["script_html"] = True
    json.dump(cat, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(page, len(units), "units,", sum(1 for u in units if not u["tr"]), "untranslated")

def pages(lang):
    d = os.path.join(ROOT, "i18n", lang)
    return sorted(json.load(open(os.path.join(d, f)))["page"] for f in os.listdir(d)
                  if f.endswith(".json") and not f.startswith("_"))

def generated(lang):
    """Pages that another build script writes for this language, found on disk under the
    folders named in languages.json "generated" (news/ is build-news.py's)."""
    out = []
    for prefix in LANGS.get("generated", []):
        for d, _, files in os.walk(os.path.join(ROOT, lang, prefix)):
            if "index.html" in files:
                out.append(os.path.relpath(os.path.join(d, "index.html"), os.path.join(ROOT, lang)).replace(os.sep, "/"))
    return sorted(out)

def url_of(page, lang=None):
    path = "/" + re.sub(r"index\.html$", "", page)
    return ("/" + lang if lang else "") + path

def absolutise(val, page):
    """Relative asset or link -> root-absolute, so the page still works one folder down."""
    if not val or re.match(r"^(?:[a-z][a-z0-9+.-]*:|//|/|#|\?|\{|\$)", val, re.I): return val
    base = os.path.dirname(page)
    path, sep, rest = re.match(r"([^?#]*)([?#]?)(.*)", val, re.S).groups()
    return "/" + os.path.normpath(os.path.join(base, path)).replace(os.sep, "/").lstrip("./") + ("/" if path.endswith("/") else "") + sep + rest

def localise_links(html, page, lang, done):
    english = []        # set while a tag links to a page that exists only in English
    def fix_url(v, link):
        v = absolutise(v, page)
        if link:
            m = re.match(r"^(?:https://(?:www\.)?ai-sustained\.com)?(/[^?#]*)([?#].*)?$", v)
            if m:
                path = m.group(1); key = path.lstrip("/")
                key = key + "index.html" if key.endswith("/") or key == "" else key
                if key in done:
                    return "/" + lang + path + (m.group(2) or "")
                if key.endswith(".html") and os.path.exists(os.path.join(ROOT, key)) and not (m.group(2) or "").startswith("#"):
                    english.append(1)
        return v
    def tag(m):
        t = m.group(0); name = re.match(r"<([\w-]+)", t).group(1).lower()
        del english[:]
        def attr(a):
            n = a.group(1).lower(); q = a.group(2); v = a.group(3)
            if n in ("src", "poster") or (n == "href" and name in ("link",)):
                v = fix_url(v, False)
            elif n == "href" or n == "action":
                v = fix_url(v, True)
            elif n == "srcset":
                v = ", ".join(" ".join([fix_url(p.split()[0], False)] + p.split()[1:]) for p in v.split(",") if p.strip())
            return a.group(1) + "=" + q + v + q
        t = re.sub(r'(?<![\w-])(src|poster|href|action|srcset)=(["\'])(.*?)\2', attr, t, flags=re.S | re.I)
        if english and name == "a" and "hreflang=" not in t:
            t = t[:-1] + ' hreflang="%s">' % LANGS["default"]["hreflang"][:2]
        return t
    parts = re.split(r"(?is)(<script\b.*?</script>|<style\b.*?</style>)", html)
    for i in range(0, len(parts), 2):
        parts[i] = re.sub(r"<[a-zA-Z][^<>]*>", tag, parts[i])
    for i in range(1, len(parts), 2):       # markup a page keeps in its scripts (the other reading depths)
        for a, b in reversed(list(script_html(parts[i]))):
            parts[i] = parts[i][:a] + re.sub(r"<[a-zA-Z][^<>]*>", tag, parts[i][a:b]) + parts[i][b:]
    return "".join(parts)

def alternates(page, langs_done):
    out = ['<link rel="alternate" hreflang="%s" href="%s%s">' % (LANGS["default"]["hreflang"], SITE, url_of(page))]
    for l in langs_done:
        out.append('<link rel="alternate" hreflang="%s" href="%s%s">' % (LANGS["languages"][l]["hreflang"], SITE, url_of(page, l)))
    out.append('<link rel="alternate" hreflang="x-default" href="%s%s">' % (SITE, url_of(page)))
    return "<!-- ais-i18n -->\n" + "\n".join(out) + "\n<!-- /ais-i18n -->"

def set_block(html, block):
    if "<!-- ais-i18n -->" in html:
        return re.sub(r"<!-- ais-i18n -->.*?<!-- /ais-i18n -->", lambda m: block, html, flags=re.S)
    return re.sub(r"(<link rel=\"canonical\"[^>]*>)", lambda m: m.group(1) + "\n" + block, html, count=1)

def switcher(html, page, here, langs_done):
    """A flag toggle at the end of the top bar's nav: one segment per language,
    the current one lit, the others links to the same page in that language."""
    html = re.sub(r"\s*<!-- ais-lang -->.*?<!-- /ais-lang -->", "", html, flags=re.S)
    opts = []
    for code in [None] + langs_done:
        meta = LANGS["default"] if code is None else LANGS["languages"][code]
        inner = '<i class="lang-flag lang-flag--%s" aria-hidden="true" translate="no"></i>%s' % (meta["flag"], meta["short"])
        if code == here:
            opts.append('<span class="lang-opt is-on" aria-current="true" lang="%s" translate="no">%s</span>' % (meta["hreflang"], inner))
        else:
            opts.append('<a class="lang-opt" href="%s" hreflang="%s" lang="%s" translate="no" aria-label="%s">%s</a>'
                        % (url_of(page, code), meta["hreflang"], meta["hreflang"], meta["switch_label"], inner))
    block = ('<!-- ais-lang --><span class="lang-toggle" role="group" aria-label="Language" translate="no">'
             + "".join(opts) + "</span><!-- /ais-lang -->")
    # the three headers on the site: home top bar, brand nav, article masthead
    # the navigation block has a </nav> of its own: look for the header's end with that block blanked out
    seen = navmod().REGION.sub(lambda m: "x" * (len(m.group(0)) - 1) + "\n", html)
    for pat in (r'<nav class="topbar-nav"[^>]*>.*?(\s*)</nav>', r'<div class="nav-links"[^>]*>.*?(\s*)</div>',
                r'<div class="masthead-right"[^>]*>.*?(\s*)</div>'):
        m = re.search(pat, seen, re.S)
        if m:
            cut = m.end() - len(m.group(0)[m.group(0).rindex("</"):]) - len(m.group(1))
            return html[:cut] + "\n    " + block + html[cut:], True
    i = html.rfind("</body>")       # no known header: a small fixed toggle, bottom left
    if i < 0: return html, False
    return html[:i] + block.replace('class="lang-toggle"', 'class="lang-toggle lang-toggle--float"') + "\n" + html[i:], True

def finish(html, page, lang, done, script=()):
    """What every translated page needs once its words are in place: the strings inside
    scripts, lang, links to translated pages, canonical, hreflang, the toggle, CSS and the note."""
    meta = LANGS["languages"][lang]
    for r in script:
        html = html.replace(r["find"], r["replace"])
    html = re.sub(r"<html([^>]*?)\slang=\"[^\"]*\"", lambda m: "<html" + m.group(1) + ' lang="%s"' % meta["hreflang"], html, count=1)
    html = localise_links(html, page, lang, done)
    can = SITE + url_of(page, lang)
    html = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m.group(1) + can, html, count=1)
    html = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + can, html, count=1)
    if 'property="og:locale"' in html:
        html = re.sub(r'(<meta property="og:locale" content=")[^"]*', lambda m: m.group(1) + meta["og_locale"], html, count=1)
    html = set_block(html, alternates(page, [lang]))
    html, ok = switcher(html, page, lang, [lang])
    if not ok: print("  no top bar nav for the language link in", page)
    css = '<style id="ais-i18n-css">' + LANGS["css"] + meta.get("css", "") + "</style>"
    html = re.sub(r'<style id="ais-i18n-css">.*?</style>\n', "", html, flags=re.S)   # the English page's own copy
    html = html.replace("</head>", css + "\n</head>", 1)
    note = '<p class="i18n-note">' + meta["note"].replace("{original}", url_of(page)) + "</p>"
    i = html.rfind("</footer>")
    return html[:i] + note + "\n" + html[i:] if i > 0 else html

def english(src, page, langs):
    """The English page with its hreflang links, the language toggle and the toggle's CSS."""
    en = set_block(src, alternates(page, langs))
    en, ok = switcher(en, page, None, langs)
    en = re.sub(r'<style id="ais-i18n-css">.*?</style>\n', "", en, flags=re.S)
    return en.replace("</head>", '<style id="ais-i18n-css">' + LANGS["css"] + "</style>\n</head>", 1)

def shared_script(lang):
    sp = os.path.join(ROOT, "i18n", lang, "_shared.json")
    return (json.load(open(sp, encoding="utf-8")) if os.path.exists(sp) else {}).get("script", [])

# ---- pages a build script generates from translated content (the Breaking pages)
MONTHS = "January February March April May June July August September October November December".split()
MON = [m[:3] for m in MONTHS]
DAYS = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split()
DATE = re.compile(r"\b(?:(%s) )?(\d{1,2}) (%s|%s) (\d{4})\b" % ("|".join(DAYS), "|".join(MONTHS), "|".join(MON)))

def load_labels(lang, name):
    """i18n/<lang>/labels/<name>.json: the fixed words of a generated section's template.
    units: exact text -> translation; patterns: a regular expression for text with a number
    or a date in it; replace: strings inside scripts and data- attributes; dates: month and
    day names; same: text that is right to leave as it is."""
    p = os.path.join(ROOT, "i18n", lang, "labels", name + ".json")
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}

def local_dates(html, d):
    """The generator's English dates (18 Dec 2026, Friday 18 December 2026) in the language's
    own form. Scripts, styles, tags and an audio transcript are left as they are."""
    if not d: return html
    def one(m):
        day_name, day, month, year = m.groups()
        long = month in MONTHS and month != "May"
        name = d["months_long"][MONTHS.index(month)] if long else d["months_short"][MON.index(month[:3])]
        out = d["long" if long else "short"].format(day=day, month=name, year=year)
        return d["with_day"].format(weekday=d["weekdays"][DAYS.index(day_name)], date=out) if day_name else out
    parts = re.split(r'(?is)(<script\b.*?</script>|<style\b.*?</style>|<details class="transcript".*?</details>|<[^<>]*>)', html)
    for i in range(0, len(parts), 2):
        parts[i] = DATE.sub(one, parts[i])
    return "".join(parts)

def apply_labels(html, lab):
    exact = {u["src"]: u["tr"] for u in lab.get("units", []) if u.get("tr")}
    pats = [(re.compile(x["match"], re.S), x["to"]) for x in lab.get("patterns", [])]
    def tr(core):
        if core in exact: return exact[core]
        for rx, to in pats:
            m = rx.fullmatch(core)
            if m: return m.expand(to)
    out = []; pos = 0
    for s, e, k in units_of(html):
        seg = html[s:e]; t = tr(seg.strip())
        if t is None: continue
        lead = seg[:len(seg) - len(seg.lstrip())]; tail = seg[len(seg.rstrip()):]
        out.append(html[pos:s] + lead + t + tail); pos = e
    html = "".join(out) + html[pos:]
    t = re.search(r"<title>(.*?)</title>", html, re.S)
    if t and tr(t.group(1).strip()) is not None:
        html = html[:t.start(1)] + tr(t.group(1).strip()) + html[t.end(1):]
    for r in lab.get("replace", []):
        html = html.replace(r["find"], r["replace"])
    return local_dates(html, lab.get("dates"))

def own_urls(html, page, lang, done):
    """Structured data and share links name pages by their full address: point them at this language's copies."""
    def fix(m):
        key = m.group(2).lstrip("/"); key = key + "index.html" if key.endswith("/") or key == "" else key
        return m.group(1) + ("/" + lang if key in done else "") + m.group(2)
    ld = lambda m: re.sub(r'("' + re.escape(SITE) + r')(/(?:[^"#?]*/)?)(?=[#"])', fix, m.group(0))
    html = re.sub(r'(?is)<script type="application/ld\+json">.*?</script>', ld, html)
    own, new = SITE + url_of(page), SITE + url_of(page, lang)
    html = html.replace('data-copy="%s"' % own, 'data-copy="%s"' % new)
    for safe in ("", "/"):
        html = html.replace(quote(own, safe=safe), quote(new, safe=safe))
    return html

def generated_page(html, page, lang, done, labels):
    """A page a build script made from translated content: translate the template's fixed
    words, then finish it like any other translated page. Returns the page; the caller writes it."""
    html = apply_labels(html, labels)
    html = finish(html, page, lang, done, shared_script(lang))
    return own_urls(html, page, lang, done)

def same_words(english_html, html, labels):
    """Text that reads the same in the English page and the translated one and is not listed
    under "same": template words still waiting for a translation, most likely."""
    ok = set(labels.get("same", []))
    en = {english_html[s:e].strip() for s, e, k in units_of(english_html)}
    out = []
    for s, e, k in units_of(html):
        core = html[s:e].strip()
        if core in en and core not in ok and re.search(r"[a-z]{3}", re.sub(r"<[^>]*>", "", core)) and core not in out:
            out.append(core)
    return out

def build(lang, only=None, quiet=False):
    """only: a set of pages to rebuild (build-news.py rebuilds the home page alone when its lead changes)."""
    meta = LANGS["languages"][lang]
    done = set(pages(lang)); tm = load_tm(lang); missing = 0
    made = set(generated(lang))
    shared = shared_script(lang)
    for page in sorted(done):
        if only is not None and page not in only: continue
        cat = json.load(open(cat_path(lang, page)))
        whole = open(os.path.join(ROOT, page), encoding="utf-8").read()
        src = without_rel(whole)
        tr = {u["id"]: u["tr"] for u in cat["units"] if u["tr"]}
        out = []; pos = 0
        deep = bool(cat.get("script_html")); held = list(script_html(src)) if deep else []
        for s, e, k in units_of(src, deep):
            seg = src[s:e]; core = seg.strip()
            t = tr.get(uid(k, core)) or tm.get(uid(k, core))
            if not t: missing += 1; print("  untranslated in", page, ":", core[:70].replace("\n", " ")); continue
            if any(a <= s < b for a, b in held) and ("`" in t or "${" in t or t.count("\\") != core.count("\\")):
                missing += 1; print("  not safe inside a script in", page, ":", t[:70].replace("\n", " ")); continue
            lead = seg[:len(seg) - len(seg.lstrip())]; tail = seg[len(seg.rstrip()):]
            out.append(src[pos:s] + lead + t + tail); pos = e
        html = "".join(out) + src[pos:]
        t = re.search(r"<title>(.*?)</title>", html, re.S)
        if t and tr.get(uid("title", t.group(1).strip())):
            html = html[:t.start(1)] + tr[uid("title", t.group(1).strip())] + html[t.end(1):]
        for r in cat.get("script", []):
            if r["find"] not in html: print("  script string not found in", page, ":", r["find"][:60]); missing += 1
            html = html.replace(r["find"], r["replace"])
        html = with_rel(html, page, lang)
        html = finish(html, page, lang, done | made, shared)   # shared: strings that recur on many pages (cookie banner, search)
        dest = os.path.join(ROOT, lang, page)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        open(dest, "w", encoding="utf-8").write(html)
        # the English page gets the same alternates and a link across
        en = english(whole, page, [lang])
        if en != whole: open(os.path.join(ROOT, page), "w", encoding="utf-8").write(en)
        if not quiet: print("built", "/" + lang + url_of(page))
    sitemap(lang, done | made)
    if not quiet: print("missing:", missing)
    return missing

def last_changed(page, lang, had):
    """The day a translated page last changed: the later of the English piece's own date (dateModified in its
    structured data) and the day the translation was first listed. A date already in the sitemap is kept unless
    the English piece has moved on, so a rebuild of every page does not make every page look new."""
    import datetime
    url = SITE + url_of(page, lang)
    days = [had[url]] if url in had else []
    src = open(os.path.join(ROOT, page), encoding="utf-8").read()
    own = re.findall(r'"dateModified"\s*:\s*"(\d{4}-\d\d-\d\d)', src)
    if not days:
        out = subprocess.run(["git", "log", "-1", "--format=%cs", "--diff-filter=A", "--", os.path.join(lang, page)], capture_output=True, text=True, cwd=ROOT).stdout.strip()
        days.append(out or datetime.date.today().isoformat())
    return max(days + own)

def sitemap(lang, done):
    """One sitemap entry per translated page, kept between markers so a re-run replaces them."""
    p = os.path.join(ROOT, "sitemap.xml"); s = open(p, encoding="utf-8").read()
    a, b = "<!-- ais-i18n:%s -->" % lang, "<!-- /ais-i18n:%s -->" % lang
    block = re.search(re.escape(a) + ".*?" + re.escape(b), s, flags=re.S)
    had = dict(re.findall(r"<loc>([^<]+)</loc>\s*<lastmod>([^<]+)</lastmod>", block.group(0))) if block else {}
    s = re.sub(r"\s*" + re.escape(a) + ".*?" + re.escape(b), "", s, flags=re.S)
    rows = "".join("\n  <url>\n    <loc>%s%s</loc>\n    <lastmod>%s</lastmod>\n    <changefreq>weekly</changefreq>\n  </url>" % (SITE, url_of(pg, lang), last_changed(pg, lang, had)) for pg in sorted(done))
    s = s.replace("</urlset>", "  " + a + rows + "\n  " + b + "\n</urlset>")
    open(p, "w", encoding="utf-8").write(s)
    llms(lang, done)

def llms(lang, done):
    """The language's own section of llms.txt, so an AI assistant asked in that language can find the
    translated pages. One line per page: its translated title and address. The section is replaced on
    every run, like the Breaking section that build-news.py keeps."""
    import html as H
    meta = LANGS["languages"][lang]; p = os.path.join(ROOT, "llms.txt")
    if not os.path.isfile(p): return
    head = "## %s (%s)" % (meta.get("name", lang), lang)
    whole = open(p, encoding="utf-8").read()
    lines = [head, meta.get("llms_note", "Translated pages. The English original prevails.") + " Index: %s/%s/" % (SITE, lang)]
    for pg in sorted(done, key=lambda x: (x.count("/"), x)):
        f = os.path.join(ROOT, lang, pg)
        if not os.path.isfile(f): continue
        src = open(f, encoding="utf-8").read()
        if re.search(r'<meta[^>]+name="robots"[^>]*noindex', src): continue
        t = re.search(r"<title>(.*?)</title>", src, re.S)
        name = re.sub(r"\s*\|\s*AI Sustained.*$", "", H.unescape(t.group(1).strip())) if t else pg
        lines.append("- [%s](%s%s)" % (name, SITE, url_of(pg, lang)))
    block = "\n".join(lines) + "\n"
    had = re.search(re.escape(head) + r"\n[\s\S]*?(?=\n## |\Z)", whole)
    # in place when the section is there (so two builds never swap sections about), at the end the first time
    out = whole[:had.start()] + block.rstrip("\n") + whole[had.end():] if had else whole.rstrip("\n") + "\n\n" + block
    if not out.endswith("\n"): out += "\n"
    if out != whole: open(p, "w", encoding="utf-8").write(out)

def memory(lang):
    """Ids kept in the language's memory files (i18n/<lang>/_*.json): words that come and go on a generated part of a
    page, such as the six editorial links on home, which change with the daily build."""
    d = os.path.join(ROOT, "i18n", lang); out = set()
    for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if f.startswith("_") and f.endswith(".json"):
            out |= {u["id"] for u in json.load(open(os.path.join(d, f))).get("units", []) if u.get("tr")}
    return out

def check(lang):
    bad = 0; kept = memory(lang)
    for page in pages(lang):
        cat = json.load(open(cat_path(lang, page)))
        src = without_rel(open(os.path.join(ROOT, page), encoding="utf-8").read())
        have = {u["id"] for u in cat["units"] if u["tr"]}
        now = {uid(k, src[s:e].strip()) for s, e, k in units_of(src, bool(cat.get("script_html")))}
        new = now - have; gone = {u["id"] for u in cat["units"]} - now - {u["id"] for u in cat["units"] if u["kind"] == "title"}
        new -= kept; gone -= kept
        if new or gone: bad += 1; print(page, "needs", len(new), "translations;", len(gone), "stale units")
    print("pages out of date:", bad); return bad

if __name__ == "__main__":
    cmd, lang = sys.argv[1], sys.argv[2]
    if cmd == "extract":
        for p in sys.argv[3:]: extract(lang, p)
    elif cmd == "build": sys.exit(1 if build(lang) else 0)
    elif cmd == "check": sys.exit(1 if check(lang) else 0)
