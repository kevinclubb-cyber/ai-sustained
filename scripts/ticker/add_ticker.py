#!/usr/bin/env python3
"""Add the AI news ticker to every site page (or refresh it where it is already there).

Each page gets two marked blocks:
  <!-- ais-ticker-head:start --> stylesheet + deferred script, just before </head>
  <!-- ais-ticker:start -->      the bar, under the page's nav or masthead

Usage:
  python3 -I scripts/ticker/add_ticker.py           # edit every page, print the count changed
  python3 -I scripts/ticker/add_ticker.py --check   # list pages missing the ticker, change nothing

build-discovery.py imports ensure_ticker() so new articles and case studies get the bar on
every publish. Pages under /learn (the assessment funnel), build fragments and the unpublished
IFG data platform draft are left out.
"""
import argparse
import glob
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))

EXCLUDE = re.compile(
    r"^(learn/|penalty/|one-shot/|article-score-cta-snippet\.html$|case-studies/ifg-data-platform/)"
    # Articles and case studies open with the editorial, not other publishers' headlines (19 Dec 2026).
    r"|^(es/)?(articles|case-studies)/[^/]+/"
    # Home leads with the site's own dated story and a film page with the film (20 Dec 2026).
    r"|^(es/)?index\.html$|^(es/)?watch/"
    r"|/(cover-source|[a-z_]+_cover|[a-z_]+_feed|pilot-competency-pyramid-index)\.html$"
)

# Bump ASSET_VERSION whenever news-ticker.css or .js changes: the zone caches /assets/* for 4 hours.
ASSET_VERSION = "4"

HEAD = """<!-- ais-ticker-head:start -->
<link rel="stylesheet" href="/assets/css/news-ticker.css?v=""" + ASSET_VERSION + """">
<script src="/assets/js/news-ticker.js?v=""" + ASSET_VERSION + """" defer></script>
<!-- ais-ticker-head:end -->
"""

BODY = """<!-- ais-ticker:start -->
<section class="ai-ticker ai-ticker--{variant}" id="ai-ticker" aria-label="Today's top AI news" data-state="loading">
  <div class="ai-ticker__label"><span class="ai-ticker__chip">AI today</span><span class="ai-ticker__time"></span></div>
  <div class="ai-ticker__viewport"></div>
  <button type="button" class="ai-ticker__pause" aria-pressed="false" aria-label="Pause the news ticker" title="Pause the news ticker" hidden><svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg><svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg></button>
</section>
<noscript><style>#ai-ticker{{display:none}}</style></noscript>
<!-- ais-ticker:end -->
"""

MARKS = re.compile(
    r"<!-- ais-ticker-head:start -->[\s\S]*?<!-- ais-ticker-head:end -->\n?"
    r"|<!-- ais-ticker:start -->[\s\S]*?<!-- ais-ticker:end -->\n?"
)


def anchor(text):
    """Where the bar goes, and which style: (index, variant). None if no anchor."""
    b = text.index("<body")
    # 1. Article and case study masthead: a rounded bar in the reading column.
    m = re.search(r'<header class="masthead"[\s\S]*?</header>\n?', text[b:])
    if m:
        return b + m.end(), "page"
    # 2. Site top bar: full width (step past a wrapper div that closes straight after it).
    m = re.search(r'<header class="topbar"[\s\S]*?</header>(\s*</div>)?\n?', text[b:])
    if m:
        return b + m.end(), "bleed"
    # 3. Older templates with a nav bar at the top.
    m = re.search(r"<nav\b[^>]*>[\s\S]*?</nav>\n?", text[b:])
    if m:
        return b + m.end(), "bleed"
    # 4. The 404 page: top of its content column.
    m = re.search(r'<main class="wrap">\n?', text[b:])
    if m:
        return b + m.end(), "page"
    # 5. No header at all: top of the page, after the background layer if there is one.
    m = re.search(r"<!-- Background: aurora\.[\s\S]*?</div>\n</div>\n", text[b:])
    if m:
        return b + m.end(), "bleed"
    m = re.search(r"<body[^>]*>\n?", text[b:])
    return b + m.end(), "bleed"


def ensure_ticker(text):
    """Return text with exactly one up-to-date copy of both ticker blocks."""
    text = MARKS.sub("", text)
    i = text.index("</head>")
    text = text[:i] + HEAD + text[i:]
    at, variant = anchor(text)
    return text[:at] + BODY.format(variant=variant) + text[at:]


def has_ticker(text):
    return "<!-- ais-ticker:start -->" in text and "<!-- ais-ticker-head:start -->" in text and 'id="ai-ticker"' in text


def site_pages():
    out = []
    for p in sorted(glob.glob(os.path.join(REPO, "**", "*.html"), recursive=True)):
        rel = os.path.relpath(p, REPO)
        if rel.startswith((".git", "node_modules")) or EXCLUDE.search(rel):
            continue
        out.append(rel)
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="list pages missing the ticker; change nothing")
    args = ap.parse_args(argv)
    pages = site_pages()
    missing, changed = [], []
    for rel in pages:
        path = os.path.join(REPO, rel)
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        if args.check:
            if not has_ticker(text):
                missing.append(rel)
            continue
        new = ensure_ticker(text)
        if new != text:
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(new)
            changed.append(rel)
    if args.check:
        print(f"{len(pages)} pages in scope, {len(missing)} missing the ticker")
        for rel in missing:
            print("  missing:", rel)
        return 1 if missing else 0
    print(f"{len(pages)} pages in scope, {len(changed)} changed")
    for rel in changed:
        print("  ", rel)
    return 0


if __name__ == "__main__":
    sys.exit(main())
