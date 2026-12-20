#!/usr/bin/env python3
"""One navigation for the whole site.

The seven destinations, their order, their words in each language and their
section colours are defined once, here. Every header on the site is written
from this list:

  topbar   home, /articles/ and /case-studies/        (<nav class="topbar-nav">)
  brand    Watch, privacy, AI disclosure and the few
           pieces with a brand bar                     (nav.brand-nav .nav-links)
  news     the Breaking pages                          (build-news.py's template)
  strip    articles, case studies and the Ledger,
           which had no site links at all              (a slim bar above the masthead)
  games    the daily games                             (beside the home link, above the switcher)

Wide screens show the links in a row where the header has one. Everywhere else,
and on every phone, the same destinations sit in one compact menu: a native
<details> with a labelled button, so it opens with scripts off, takes Enter and
Space, and closes on Escape with focus back on the button.

build-discovery.py calls apply() on every hand-written page, build-news.py calls
links() and menu() from its template, and i18n.py lifts each block out of the
English page and writes it again in the page's language (the labels are here, not
in the translation catalogues). Never hand-edit between <!-- ais-nav:…:start -->
and <!-- ais-nav:…:end -->.

A link to a section with no page in a language keeps its real English address;
i18n.py marks it hreflang="en" and the menu says "en inglés" beside it.
The current section carries aria-current and a paper-coloured bar, which is
deliberately not the acid colour of the Breaking key (that key is a promotion,
not a "you are here").
"""
import html
import re

# key, address, English, Spanish, section colour
ITEMS = [
    ("breaking", "/news/", "Breaking", "Última hora", "#E8FF3A"),
    ("editorial", "/articles/", "Editorial", "Editorial", "#D8F3DC"),
    ("cases", "/case-studies/", "Case studies", "Casos prácticos", "#F2ECD9"),
    ("watch", "/watch/", "Watch", "Vídeos", "#C9B8FF"),
    ("play", "/#daily", "Play", "Jugar", "#FFC9A8"),
    ("ledger", "/ledger/", "Ledger", "Registro", "#A8D8FF"),
    ("about", "/#about", "About", "Autor", "#F7E7A0"),
]
# Kept reachable from the menu on every page, below the seven.
MORE = [
    ("learn", "/learn/", "Learn", "Aprender"),
    ("score", "/learn/score/", "AI Survival Score · 3 min", "AI Survival Score · 3 min"),
    ("subscribe", "/#subscribe", "Subscribe", "Suscríbete"),
    ("search", "/articles/#search", "Search", "Buscar"),
]
WORDS = {
    "en": {"menu": "Menu", "site": "Site", "here": "You are here", "home": "AI Sustained, home"},
    "es": {"menu": "Menú", "site": "Sitio", "here": "Estás aquí", "home": "AI Sustained, inicio"},
}
GAMES = ("/penalty/", "/one-shot/", "/100/", "/stop-press/", "/outvoted/")
KINDS = ("links-topbar", "links-brand", "strip", "menu-games")
REGION = re.compile(r"[ \t]*<!-- ais-nav:([\w-]+):start -->[\s\S]*?<!-- ais-nav:\1:end -->\n?")
HOLD = "<!-- ais-nav:%s -->"

ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'

# One style block and one script, carried by the first block on a page. Literal colours: older templates
# define no custom properties. 
CSS = (
    ".ais-menu{position:relative;display:inline-block;vertical-align:middle;text-align:left}"
    ".ais-menu>summary{list-style:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;min-width:44px;"
    "padding:0 14px;border:1px solid rgba(242,236,217,.34);border-radius:10px;background:rgba(10,15,12,.3);color:#F2ECD9;cursor:pointer;"
    "font:600 11px/1 'JetBrains Mono',monospace;letter-spacing:.16em;text-transform:uppercase;user-select:none;-webkit-tap-highlight-color:transparent}"
    ".ais-menu>summary::-webkit-details-marker{display:none}"
    ".ais-menu>summary svg{width:18px;height:18px;flex:none}"
    ".ais-menu>summary:hover{border-color:#F2ECD9}"
    ".ais-menu[open]>summary{background:#F2ECD9;border-color:#F2ECD9;color:#0A0F0C}"
    ".ais-menu>summary:focus-visible{outline:2px solid #E8FF3A;outline-offset:3px}"
    ".ais-menu-panel{position:absolute;z-index:120;top:calc(100% + 10px);left:0;width:min(304px,calc(100vw - 24px));padding:10px;border-radius:14px;"
    "background:#10291F;border:1px solid rgba(242,236,217,.24);box-shadow:0 26px 54px -18px rgba(0,0,0,.8);letter-spacing:0;text-transform:none}"
    ".ais-menu--right .ais-menu-panel{left:auto;right:0}"
    ".ais-menu-panel ul{list-style:none;margin:0;padding:0}"
    ".ais-menu-panel li{margin:0;padding:0}"
    ".ais-menu-panel a{display:flex!important;align-items:center;gap:12px;min-height:44px;padding:4px 12px;border:0;border-radius:9px;color:#F2ECD9;"
    "text-decoration:none;font:600 15px/1.25 'Space Grotesk',system-ui,sans-serif;letter-spacing:0;text-transform:none;white-space:normal;"
    "background:none;box-shadow:none;transform:none}"
    ".ais-menu-panel a::before,.ais-menu-panel a::after{content:none!important}"
    ".ais-menu-panel a:hover{background:rgba(242,236,217,.09);color:#F2ECD9}"
    ".ais-menu-panel a:focus-visible{outline:2px solid #E8FF3A;outline-offset:-2px}"
    ".ais-menu-dot{flex:none;width:10px;height:10px;border-radius:3px;background:var(--c,#F2ECD9)}"
    ".ais-menu-l{flex:1 1 auto;min-width:0}"
    ".ais-menu-here{flex:none;font:600 9.5px/1 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:rgba(242,236,217,.72)}"
    ".ais-menu-panel a[aria-current]{background:rgba(242,236,217,.1);box-shadow:inset 3px 0 0 #F2ECD9}"
    ".ais-menu-more{margin-top:8px!important;padding-top:8px!important;border-top:1px solid rgba(242,236,217,.16)}"
    ".ais-menu-more a{font:500 14px/1.25 'Inter',system-ui,sans-serif;color:#D8F3DC}"
    'html[lang="es"] .ais-menu-panel a[hreflang="en"] .ais-menu-l::after{content:" · en inglés";font-weight:400;font-size:12px;opacity:.7}'
    # the links in a row: the current section is marked by a paper bar, not by the Breaking key's colour
    ".topbar-nav>a[aria-current],.nav-links>a[aria-current]{position:relative}"
    ".topbar-nav>a[aria-current]:not(.nav-breaking){color:#F2ECD9}"
    ".topbar-nav>a[aria-current]::after,.nav-links>a[aria-current]::after{content:'';position:absolute;left:0;right:0;bottom:-6px;height:2px;"
    "border-radius:2px;background:#F2ECD9}"
    # where the row gives way to the menu
    ".ais-menu--bar{display:none}"
    "@media(max-width:860px){.topbar-nav>.ais-menu--bar{display:inline-block}.topbar-nav>a:not(.nav-breaking){display:none!important}}"
    "@media(max-width:1179px){.nav-links{display:flex!important;align-items:center}.nav-links>.ais-menu--bar{display:inline-block}"
    ".nav-links>a:not(.on):not([aria-current]){display:none!important}}"
    "@media(max-width:640px){.nav-links>a:not(.on){display:none!important}}"
    "@media(max-width:380px){.ais-menu--bar>summary{padding:0 10px}.ais-menu--bar .ais-menu-w{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}}"
    "@media(max-width:560px){.ais-menu--games{margin-left:8px}.ais-menu--games>summary{padding:0 10px}"
    ".ais-menu--games .ais-menu-w{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}}"
    "@media(max-width:350px){.bar{gap:5px}.bar .home{letter-spacing:.02em}.ais-menu--games{margin-left:0}.ais-menu--games>summary{min-width:40px;padding:0 8px}}"
    # the slim bar on pages that had no site links
    ".ais-strip{position:relative;z-index:60;display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box;"
    "max-width:1320px;margin:0 auto;padding:4px 20px 0}"
    ".ais-strip *{box-sizing:border-box}"
    ".ais-strip-home{display:inline-flex;align-items:center;gap:10px;min-height:44px;color:#F2ECD9;text-decoration:none;border:0;"
    "font:700 16px/1 'Space Grotesk',system-ui,sans-serif;letter-spacing:-.01em}"
    ".ais-strip-home img{width:30px;height:30px;display:block}"
    ".ais-strip-home:hover{color:#E8FF3A}"
    ".ais-strip-home:focus-visible{outline:2px solid #E8FF3A;outline-offset:3px}"
    "@media(max-width:640px){.ais-strip{padding:2px 14px 0}}"
    # games: beside the home link, never a second row
    ".ais-menu--games{margin:0 auto 0 12px}"
    # Breaking: its links row is 32px tall and pinned, so the key is drawn slim and keeps a 44px touch area
    ".ais-menu--slim>summary,.ais-menu--games>summary{position:relative;min-height:28px;padding:0 11px;border-radius:8px}"
    ".ais-menu--slim>summary::before,.ais-menu--games>summary::before{content:'';position:absolute;left:0;right:0;top:-8px;bottom:-8px}"
    # the floating Search key would sit on the content on a phone: Search is in the menu there
    "@media(max-width:640px){.ss-root .ss-fab{display:none!important}}"
    "@media print{.ais-menu,.ais-strip{display:none!important}}"
)
JS = (
    "(function(){var ms=[].slice.call(document.querySelectorAll('details.ais-menu'));if(!ms.length)return;"
    "ms.forEach(function(d){var s=d.querySelector('summary'),p=d.querySelector('.ais-menu-panel');"
    "d.addEventListener('toggle',function(){if(!d.open)return;p.style.transform='';var r=p.getBoundingClientRect(),w=document.documentElement.clientWidth,x=0;"
    "if(r.right>w-8)x=w-8-r.right;if(r.left+x<8)x=8-r.left;if(x)p.style.transform='translateX('+x+'px)';});"
    "d.addEventListener('keydown',function(e){if(e.key==='Escape'&&d.open){d.open=false;s.focus();e.stopPropagation();}});"
    "document.addEventListener('click',function(e){if(d.open&&!d.contains(e.target))d.open=false;});"
    "p.addEventListener('click',function(e){var a=e.target.closest?e.target.closest('a'):null;if(!a)return;"
    "if(a.hasAttribute('data-ais-search')&&typeof window.ssOpen==='function'){e.preventDefault();d.open=false;window.ssOpen();return;}"
    "d.open=false;});});"
    "function hash(){if(location.hash==='#search'&&typeof window.ssOpen==='function')window.ssOpen();}"
    "if(document.readyState==='complete')hash();else window.addEventListener('load',hash);})();"
)


def esc(t):
    return html.escape(str(t), quote=True)


def section(url):
    """Which of the seven a page belongs to, or None (home, privacy and the like)."""
    if url.startswith("/news/"):
        return "breaking"
    if url.startswith("/articles/"):
        return "editorial"
    if url.startswith("/case-studies/"):
        return "cases"
    if url.startswith("/watch/"):
        return "watch"
    if url in GAMES:
        return "play"
    if url.startswith("/ledger/"):
        return "ledger"
    return None


def _current(key, href, url):
    if section(url) != key:
        return ""
    return ' aria-current="page"' if href == url else ' aria-current="true"'


def _href(href, url):
    # on the home page the two home anchors stay in-page links
    return href[1:] if url == "/" and href.startswith("/#") else href


def links(url, lang="en", shell="topbar"):
    """The seven as a row of links, in the classes the given header already styles."""
    col = 3 if lang == "es" else 2
    out = []
    for item in ITEMS:
        key, href = item[0], item[1]
        cls, extra = "", ""
        if key == "breaking":
            cls = "nav-breaking" if shell == "topbar" else ("on" if section(url) == "breaking" else "")
        if key == "play" and url == "/":
            extra = ' data-play="top_nav"'
        out.append(
            f'<a href="{_href(href, url)}"' + (f' class="{cls}"' if cls else "") + _current(key, href, url) + extra + f">{esc(item[col])}</a>"
        )
    return out


def menu(url, lang="en", variant="bar", first=True):
    """The compact menu. variant: bar (inside a row of links), right (end of the strip), games, slim (Breaking)."""
    w = WORDS.get(lang, WORDS["en"])
    col = 3 if lang == "es" else 2
    cls = {"bar": "ais-menu--bar", "right": "ais-menu--right", "games": "ais-menu--games", "slim": "ais-menu--bar ais-menu--slim"}[variant]
    rows = []
    for key, href, _en, _es, colour in ITEMS:
        cur = _current(key, href, url)
        here = f'<span class="ais-menu-here">{w["here"]}</span>' if cur else ""
        label = ITEMS[[i[0] for i in ITEMS].index(key)][col]
        rows.append(
            f'<li><a href="{_href(href, url)}"{cur} style="--c:{colour}"><i class="ais-menu-dot" aria-hidden="true"></i>'
            f'<span class="ais-menu-l">{esc(label)}</span>{here}</a></li>'
        )
    more = []
    for item in MORE:
        search = " data-ais-search" if item[0] == "search" else ""
        more.append(f'<li><a href="{_href(item[1], url)}"{search}><span class="ais-menu-l">{esc(item[col])}</span></a></li>')
    head = f"<style>{CSS}</style>" if first else ""
    tail = f"<script>{JS}</script>" if first else ""
    return (
        f'{head}<details class="ais-menu {cls}"><summary>{ICON}<span class="ais-menu-w">{w["menu"]}</span></summary>'
        f'<nav class="ais-menu-panel" aria-label="{w["site"]}"><ul>{"".join(rows)}</ul>'
        f'<ul class="ais-menu-more">{"".join(more)}</ul></nav></details>{tail}'
    )


def block(kind, url, lang="en"):
    """One marked block, as it goes into a page."""
    w = WORDS.get(lang, WORDS["en"])
    if kind in ("links-topbar", "links-brand"):
        shell = kind.split("-")[1]
        pad = "      " if shell == "topbar" else "      "
        body = pad + menu(url, lang, "bar") + "\n" + "\n".join(pad + a for a in links(url, lang, shell))
    elif kind == "strip":
        home = "/" if lang == "en" else "/"   # i18n.py points it at the translated home page
        body = (
            f'<nav class="ais-strip" aria-label="{w["site"]}"><a class="ais-strip-home" href="{home}" aria-label="{w["home"]}">'
            f'<img src="/learn/logo_mark_white.png" alt="" width="30" height="30"><span>AI Sustained</span></a>'
            f'{menu(url, lang, "right")}</nav>'
        )
    elif kind == "menu-games":
        body = "    " + menu(url, lang, "games")
    else:
        raise ValueError(kind)
    return f"<!-- ais-nav:{kind}:start -->\n{body}\n<!-- ais-nav:{kind}:end -->\n"


def strip(text):
    """The page without any block this module wrote."""
    return REGION.sub("", text)


def hold(text):
    """Each block swapped for a placeholder that names its kind (i18n.py: the words are not translation units)."""
    return REGION.sub(lambda m: HOLD % m.group(1) + "\n", text)


def unhold(text, url, lang):
    return re.sub(r"<!-- ais-nav:([\w-]+) -->\n?", lambda m: block(m.group(1), url, lang), text)


def apply(text, url):
    """Write the navigation into a hand-written page. Returns (page, shell) with shell None when the page has no place for it."""
    text = strip(text)
    m = re.search(r'(<nav class="topbar-nav">\n)([\s\S]*?)(?=[ \t]*<!-- ais-lang -->|[ \t]*</nav>)', text)
    if m:
        return text[: m.end(1)] + block("links-topbar", url) + text[m.end(2):], "topbar"
    m = re.search(r'(<nav class="brand-nav">[\s\S]*?<div class="nav-links">\n)([\s\S]*?)(?=[ \t]*<!-- ais-lang -->|[ \t]*</div>)', text)
    if m:
        return text[: m.end(1)] + block("links-brand", url) + text[m.end(2):], "brand"
    if url in GAMES:
        m = re.search(r'<a class="home" href="/">[\s\S]*?</a>', text)
        if m:
            return text[: m.end()] + block("menu-games", url) + text[m.end():], "games"
        return text, None
    if 'class="masthead' in text and not re.search(r'<a class="brand"', text):
        m = re.search(r"<!-- End Google Tag Manager \(noscript\) -->\n", text) or re.search(r"<body[^>]*>\n", text)
        if m:
            return text[: m.end()] + block("strip", url) + text[m.end():], "strip"
    return text, None
