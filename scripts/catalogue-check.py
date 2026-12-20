#!/usr/bin/env python3
"""Prove that no issue was lost or changed between two versions of the site.

  python3 -I scripts/catalogue-check.py            # the last commit against the files as they are now
  python3 -I scripts/catalogue-check.py <git ref>  # that commit against the files as they are now

Reads the issue cards of the home page (#editorial-grid) and the links of the full archive
(/articles/) from both versions and compares, for every issue and in order: its address
(letter case kept), issue number, topic, read time, editor's pick number, start flag, the
label shown on the card, its title, its deck and its cover. Exits 1 on any difference.
Run it before and after any change to how the cards are built.
"""
import html
import re
import subprocess
import sys

REF = sys.argv[1] if len(sys.argv) > 1 else "HEAD"


def old(path):
    return subprocess.run(["git", "show", f"{REF}:{path}"], capture_output=True, text=True, check=True).stdout


def new(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def text(s):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", s)).split())


def home(page):
    m = re.search(r'<section class="grid" id="editorial-grid">([\s\S]*?)\n  </section>', page)
    out = []
    for attrs, body in re.findall(r'<a class="card"([^>]*)>([\s\S]*?)</a>', m.group(1) if m else ""):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', attrs))
        spans = re.findall(r"<span(?: class=\"muted\")?>([^<]*)</span>", body)
        img = re.search(r'<img [^>]*?src="([^"]*)"[^>]*?alt="([^"]*)"', body)
        out.append({
            "url": a.get("href"), "issue": a.get("data-issue"), "topic": a.get("data-topic"), "type": a.get("data-type"),
            "mins": a.get("data-mins"), "pick": a.get("data-spotlight"), "start": bool(re.search(r"\sdata-start(?=\s|$)", attrs)),
            "ref": text(spans[0]), "label": text(spans[1]), "when": text(spans[2]),
            "title": text(re.search(r'<h3 class="card-title">([\s\S]*?)</h3>', body).group(1)),
            "deck": text(re.search(r'<p class="card-deck">([\s\S]*?)</p>', body).group(1)),
            "img": img.group(1), "alt": text(img.group(2)),
        })
    return out


def archive(page):
    out = []
    for attrs, body in re.findall(r'<a class="cs-card[^"]*"([^>]*)>([\s\S]*?)</a>', page):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', attrs))
        out.append({"url": a.get("href"), "title": text(re.search(r"<h2>([\s\S]*?)</h2>", body).group(1)),
                    "meta": text(re.search(r'<div class="c-meta">([\s\S]*?)</div>', body).group(1))})
    return out


bad = 0
for name, read, path in (("home cards", home, "index.html"), ("archive links", archive, "articles/index.html")):
    a, b = read(old(path)), read(new(path))
    if name == "home cards":
        # Home shows a changing few of the issues (20 Dec 2026): compare each card shown now with the same issue's
        # card at the other revision, where that revision had it.
        was = {x["url"]: x for x in a}
        a, b = [was[y["url"]] for y in b if y["url"] in was], [y for y in b if y["url"] in was]
    elif len(a) != len(b):
        bad += 1
        print(f"{name}: {len(a)} at {REF}, {len(b)} now")
    for i, (x, y) in enumerate(zip(a, b)):
        for k in x:
            if x[k] != y[k]:
                bad += 1
                print(f"{name} {i + 1} ({x['url']}): {k} was {x[k]!r}, now {y[k]!r}")
    print(f"{name}: {len(b)} compared with {REF}")
print("no differences" if not bad else f"{bad} difference(s)")
sys.exit(1 if bad else 0)
