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
See i18n/README.md.
"""
import sys, os, re, json, hashlib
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
        if re.search(r"[^\W\d_]", data):
            self.stack[-1][2] = True
    def handle_entityref(self, name): pass
    def handle_charref(self, name): pass

def units_of(src):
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
    src = open(os.path.join(ROOT, page), encoding="utf-8").read()
    p = cat_path(lang, page)
    old = json.load(open(p)) if os.path.exists(p) else {"script": []}
    tm = load_tm(lang); seen = set(); units = []
    title = re.search(r"<title>(.*?)</title>", src, re.S)
    found = [("title", title.group(1))] if title else []
    found += [(k, src[s:e]) for s, e, k in units_of(src)]
    for kind, text in found:
        i = uid(kind, text.strip())
        if i in seen: continue
        seen.add(i)
        units.append({"id": i, "kind": kind, "src": text.strip(), "tr": tm.get(i, "")})
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump({"page": page, "units": units, "script": old.get("script", [])},
              open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(page, len(units), "units,", sum(1 for u in units if not u["tr"]), "untranslated")

def pages(lang):
    d = os.path.join(ROOT, "i18n", lang)
    return sorted(json.load(open(os.path.join(d, f)))["page"] for f in os.listdir(d)
                  if f.endswith(".json") and not f.startswith("_"))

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
    for pat in (r'<nav class="topbar-nav"[^>]*>.*?(\s*)</nav>', r'<div class="nav-links"[^>]*>.*?(\s*)</div>',
                r'<div class="masthead-right"[^>]*>.*?(\s*)</div>'):
        m = re.search(pat, html, re.S)
        if m:
            cut = m.end() - len(m.group(0)[m.group(0).rindex("</"):]) - len(m.group(1))
            return html[:cut] + "\n    " + block + html[cut:], True
    i = html.rfind("</body>")       # no known header: a small fixed toggle, bottom left
    if i < 0: return html, False
    return html[:i] + block.replace('class="lang-toggle"', 'class="lang-toggle lang-toggle--float"') + "\n" + html[i:], True

def build(lang):
    meta = LANGS["languages"][lang]
    done = set(pages(lang)); tm = load_tm(lang); missing = 0
    sp = os.path.join(ROOT, "i18n", lang, "_shared.json")
    shared = json.load(open(sp)) if os.path.exists(sp) else {}
    for page in sorted(done):
        cat = json.load(open(cat_path(lang, page)))
        src = open(os.path.join(ROOT, page), encoding="utf-8").read()
        tr = {u["id"]: u["tr"] for u in cat["units"] if u["tr"]}
        out = []; pos = 0
        for s, e, k in units_of(src):
            seg = src[s:e]; core = seg.strip()
            t = tr.get(uid(k, core)) or tm.get(uid(k, core))
            if not t: missing += 1; print("  untranslated in", page, ":", core[:70].replace("\n", " ")); continue
            lead = seg[:len(seg) - len(seg.lstrip())]; tail = seg[len(seg.rstrip()):]
            out.append(src[pos:s] + lead + t + tail); pos = e
        html = "".join(out) + src[pos:]
        t = re.search(r"<title>(.*?)</title>", html, re.S)
        if t and tr.get(uid("title", t.group(1).strip())):
            html = html[:t.start(1)] + tr[uid("title", t.group(1).strip())] + html[t.end(1):]
        for r in cat.get("script", []):
            if r["find"] not in html: print("  script string not found in", page, ":", r["find"][:60]); missing += 1
            html = html.replace(r["find"], r["replace"])
        for r in shared.get("script", []):      # strings that recur on many pages (cookie banner, search)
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
        html = html.replace("</head>", css + "\n</head>", 1)
        note = '<p class="i18n-note">' + meta["note"].replace("{original}", url_of(page)) + "</p>"
        i = html.rfind("</footer>")
        html = html[:i] + note + "\n" + html[i:] if i > 0 else html
        dest = os.path.join(ROOT, lang, page)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        open(dest, "w", encoding="utf-8").write(html)
        # the English page gets the same alternates and a link across
        en = set_block(src, alternates(page, [lang]))
        en, ok = switcher(en, page, None, [lang])
        en = re.sub(r'<style id="ais-i18n-css">.*?</style>\n', "", en, flags=re.S)
        en = en.replace("</head>", '<style id="ais-i18n-css">' + LANGS["css"] + "</style>\n</head>", 1)
        if en != src: open(os.path.join(ROOT, page), "w", encoding="utf-8").write(en)
        print("built", "/" + lang + url_of(page))
    sitemap(lang, done)
    print("missing:", missing)
    return missing

def sitemap(lang, done):
    """One sitemap entry per translated page, kept between markers so a re-run replaces them."""
    p = os.path.join(ROOT, "sitemap.xml"); s = open(p, encoding="utf-8").read()
    a, b = "<!-- ais-i18n:%s -->" % lang, "<!-- /ais-i18n:%s -->" % lang
    s = re.sub(r"\s*" + re.escape(a) + ".*?" + re.escape(b), "", s, flags=re.S)
    rows = "".join("\n  <url>\n    <loc>%s%s</loc>\n    <changefreq>weekly</changefreq>\n  </url>" % (SITE, url_of(pg, lang)) for pg in sorted(done))
    s = s.replace("</urlset>", "  " + a + rows + "\n  " + b + "\n</urlset>")
    open(p, "w", encoding="utf-8").write(s)

def check(lang):
    bad = 0
    for page in pages(lang):
        cat = json.load(open(cat_path(lang, page)))
        src = open(os.path.join(ROOT, page), encoding="utf-8").read()
        have = {u["id"] for u in cat["units"] if u["tr"]}
        now = {uid(k, src[s:e].strip()) for s, e, k in units_of(src)}
        new = now - have; gone = {u["id"] for u in cat["units"]} - now - {u["id"] for u in cat["units"] if u["kind"] == "title"}
        if new or gone: bad += 1; print(page, "needs", len(new), "translations;", len(gone), "stale units")
    print("pages out of date:", bad); return bad

if __name__ == "__main__":
    cmd, lang = sys.argv[1], sys.argv[2]
    if cmd == "extract":
        for p in sys.argv[3:]: extract(lang, p)
    elif cmd == "build": sys.exit(1 if build(lang) else 0)
    elif cmd == "check": sys.exit(1 if check(lang) else 0)
