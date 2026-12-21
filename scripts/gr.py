#!/usr/bin/env python3
"""Guardrails, the hidden game behind the brick wall on the home page (21 Dec 2026).

  python3 -I scripts/gr.py wall off    # the kill switch: take the quest key and its loader off the home page
  python3 -I scripts/gr.py wall on     # put them back
  python3 -I scripts/gr.py audio       # list the files in gr/audio/ in manifest.js (run after adding a sound)
  python3 -I scripts/gr.py check       # sizes against the budgets, and that nothing gives the game away

After `wall on` or `wall off` rebuild the Spanish page:  python3 -I scripts/i18n.py build es

The wall is the block between <!-- gr-wall:start --> and <!-- gr-wall:end --> in index.html.
Everything else lives in /gr/ and is only fetched after the quest key is pressed.
"""
import sys, os, re, gzip

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOME = os.path.join(ROOT, "index.html")
GR = os.path.join(ROOT, "gr")
REGION = re.compile(r"<!-- gr-wall:start -->[\s\S]*?<!-- gr-wall:end -->")

# Raise this whenever a file in /gr/ changes: browsers keep the old ones for hours otherwise.
# The same number is written into the imports in game.js and intro.js (audio.js, intro.js).
VERSION = "4"

CSS = (
    ".gr-q{display:flex;justify-content:center;margin:22px 0 0}"
    ".gr-q .btn-tone{width:296px;max-width:100%}"
    # on phones the lead key fills its card, which leaves it 81px narrower than the screen; this keeps the two keys one size
    "@media(max-width:720px){.gr-q .btn-tone{width:calc(100vw - 81px)}}"
    "@media print{.gr-q{display:none}}"
)

def block():
    # The key borrows the home lead's halftone key (.btn-tone in index.html): its tilt, ripple and click come with the class.
    return ("<!-- gr-wall:start -->\n"
            "    <style>" + CSS + "</style>\n"
            '    <p class="gr-q"><button type="button" class="btn-tone" id="gr-quest" aria-haspopup="dialog"><span class="face">Unlock the Hidden Quest</span></button></p>\n'
            '    <script src="/gr/loader.js?v=' + VERSION + '" defer></script>\n'
            "    <!-- gr-wall:end -->")

def wall(state):
    html = open(HOME, encoding="utf-8").read()
    if not REGION.search(html):
        sys.exit("gr-wall markers not found in index.html")
    new = block() if state == "on" else "<!-- gr-wall:start -->\n    <!-- gr-wall:end -->"
    out = REGION.sub(lambda m: new, html, count=1)
    if out != html:
        open(HOME, "w", encoding="utf-8").write(out)
    print("wall", state, "(now run: python3 -I scripts/i18n.py build es)")

def audio():
    folder = os.path.join(GR, "audio")
    files = sorted(f for f in os.listdir(folder) if f.lower().endswith(".mp3"))
    path = os.path.join(folder, "manifest.js")
    src = open(path, encoding="utf-8").read()
    line = "export const READY = [" + ", ".join("'%s'" % f for f in files) + "];"
    out, n = re.subn(r"export const READY = \[[^\]]*\];", line, src, count=1)
    if n != 1:
        sys.exit("READY line not found in manifest.js")
    open(path, "w", encoding="utf-8").write(out)
    known = set(re.findall(r"file: '([^']+)'", out))
    total = sum(os.path.getsize(os.path.join(folder, f)) for f in files)
    print("audio: %d file(s), %.0f kB" % (len(files), total / 1024))
    for f in files:
        size = os.path.getsize(os.path.join(folder, f))
        limit = 1536 if f.startswith("music_") else 64 if f == "tunnel_journey.mp3" else 40
        note = "" if f in known else "  (no cue uses this name)"
        if size > limit * 1024: note += "  (over %d kB)" % limit
        print("  %-18s %6.0f kB%s" % (f, size / 1024, note))
    for f in sorted(known - set(files)):
        print("  %-18s missing: that cue is silent" % f)
    music = sorted(os.path.getsize(os.path.join(folder, f)) for f in files if f.startswith("music_"))
    one = total - sum(music[:-1])
    print("  one visit downloads at most %.0f kB (one music track per visit)" % (one / 1024))
    if one > 2 * 1024 * 1024:
        print("  over the 2 MB budget for one visit")
    credits = open(os.path.join(folder, "CREDITS.md"), encoding="utf-8").read()
    for f in files:
        if f not in credits:
            print("  %s is not listed in CREDITS.md" % f)

def gz(data):
    return len(gzip.compress(data, 9))

def check():
    bad = 0
    html = open(HOME, encoding="utf-8").read()
    m = REGION.search(html)
    loader = open(os.path.join(GR, "loader.js"), "rb").read()
    home = gz((m.group(0) if m else "").encode() + loader)
    print("home page cost: %d bytes compressed (budget 2048)" % home)
    bad += home > 2048
    code = b"".join(open(os.path.join(GR, f), "rb").read() for f in sorted(os.listdir(GR)) if f.endswith(".js") and f != "loader.js")
    code += open(os.path.join(GR, "audio", "manifest.js"), "rb").read()
    print("game code: %d bytes compressed (budget 35840)" % gz(code))
    bad += gz(code) > 35840
    # Nothing the home page loads may give the game away.
    seen = ((m.group(0) if m else "") + loader.decode()).lower()
    for word in ("robot", "agent", "guardrail", "tunnel", "museum.js", "game over"):
        if word in seen:
            print("gives it away on the home page:", word); bad += 1
    print("failures:", bad)
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["wall"] and a[1:2] in (["on"], ["off"]): wall(a[1])
    elif a == ["audio"]: audio()
    elif a == ["check"]: check()
    else: sys.exit(__doc__)
