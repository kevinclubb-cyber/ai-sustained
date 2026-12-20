#!/usr/bin/env python3
"""Tell Bing (and every search engine that reads IndexNow) which pages have just changed.

    python3 scripts/indexnow.py <older commit> <newer commit>      # the pages changed between two commits
    python3 scripts/indexnow.py --urls /news/ /articles/<slug>/    # or name them
    add --dry-run to print the list and send nothing

A page is an index.html; its address is its folder. Pages that carry noindex, drafts in _hold/ and build
tooling are left out. The key is the root <32 hex>.txt file: it is public by design (the search engine reads
it from the site to check the sender owns the domain), so nothing here is a secret.

.github/workflows/indexnow.yml runs this after a push to main, and build-news.yml after it has pushed the
rebuilt Breaking pages (a push made by a workflow does not start another workflow). It never fails a build:
a refused or failed submission prints a note and exits 0.
"""
import json
import os
import re
import subprocess
import sys
import urllib.request

HOST = "ai-sustained.com"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP = ("_hold/", "scripts/", "docs/", "assets/", "functions/", "cover-set/", "content/", "i18n/", "data/")
LIMIT = 10000  # IndexNow's cap for one request


def key():
    names = [f for f in os.listdir(ROOT) if re.fullmatch(r"[0-9a-f]{32}\.txt", f)]
    if len(names) != 1:
        return None
    name = names[0][:-4]
    return name if open(os.path.join(ROOT, names[0]), encoding="utf-8").read().strip() == name else None


def changed(older, newer):
    out = subprocess.run(
        ["git", "diff", "--name-only", "--diff-filter=AM", older, newer], capture_output=True, text=True, cwd=ROOT
    )
    if out.returncode:
        print("indexnow: could not compare", older, "and", newer, "-", out.stderr.strip()[:200])
        return []
    return [p for p in out.stdout.splitlines() if p == "index.html" or p.endswith("/index.html")]


def address(path):
    """The page's address, or None when it should not be sent."""
    if path.startswith(SKIP) or "/." in "/" + path:
        return None
    full = os.path.join(ROOT, path)
    if not os.path.isfile(full):
        return None
    head = open(full, encoding="utf-8", errors="ignore").read(200000).split("</head>")[0]
    robots = re.search(r'<meta[^>]+name=["\']robots["\'][^>]*content=["\']([^"\']*)', head, re.I)
    if robots and "noindex" in robots.group(1).lower():
        return None
    return "https://%s/%s" % (HOST, path[: -len("index.html")])


def main(argv):
    dry = "--dry-run" in argv
    argv = [a for a in argv if a != "--dry-run"]
    if argv[:1] == ["--urls"]:
        paths = [u.strip("/") + "/index.html" if u.strip("/") else "index.html" for u in argv[1:]]
    elif len(argv) == 2:
        paths = changed(argv[0], argv[1])
    else:
        print(__doc__)
        return 0
    urls = sorted({u for u in map(address, paths) if u})[:LIMIT]
    if not urls:
        print("indexnow: no pages to send")
        return 0
    k = key()
    if not k:
        print("indexnow: no key file at the repo root, nothing sent")
        return 0
    print("indexnow: %d page(s)" % len(urls))
    for u in urls:
        print("  ", u)
    if dry:
        print("indexnow: dry run, nothing sent")
        return 0
    body = json.dumps({"host": HOST, "key": k, "keyLocation": "https://%s/%s.txt" % (HOST, k), "urlList": urls}).encode()
    req = urllib.request.Request(
        "https://api.indexnow.org/indexnow", data=body, headers={"Content-Type": "application/json; charset=utf-8"}
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print("indexnow: sent, HTTP", r.status)
    except Exception as e:  # never fail the build over a notification
        print("indexnow: not sent -", e)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
