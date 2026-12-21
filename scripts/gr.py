#!/usr/bin/env python3
"""Guardrails, the hidden game behind the brick wall on the home page (21 Dec 2026).

  python3 -I scripts/gr.py wall off    # the kill switch: take the wall and its loader off the home page
  python3 -I scripts/gr.py wall on     # put them back
  python3 -I scripts/gr.py audio       # list the files in gr/audio/ in manifest.js (run after adding a sound)
  python3 -I scripts/gr.py check       # sizes against the budgets, and that nothing gives the game away

After `wall on` or `wall off` rebuild the Spanish page:  python3 -I scripts/i18n.py build es

The wall is the block between <!-- gr-wall:start --> and <!-- gr-wall:end --> in index.html.
Everything else lives in /gr/ and is only fetched after a brick is pushed.
"""
import sys, os, re, gzip

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOME = os.path.join(ROOT, "index.html")
GR = os.path.join(ROOT, "gr")
REGION = re.compile(r"<!-- gr-wall:start -->[\s\S]*?<!-- gr-wall:end -->")

CSS = (
    ".gr-w{display:flex;flex-direction:column;align-items:flex-end;width:max-content;margin:-36px 0 0 auto}"
    "#gr-wall{display:grid;grid-template-columns:repeat(3,36px);gap:8px 2px;padding:3px 3px 9px;background:#3A2A22;"
    "border-top:4px solid #F2ECD9;box-shadow:inset 0 1px #E8FF3A,0 5px 0 rgba(0,0,0,.28)}"
    "#gr-wall button{-webkit-appearance:none;appearance:none;display:block;width:36px;height:36px;margin:0;padding:0;border:0;border-radius:0;"
    "background:linear-gradient(90deg,transparent calc(50% - 1px),#3A2A22 0 calc(50% + 1px),transparent 0) 0 100%/100% 50% no-repeat,"
    "linear-gradient(#D07A5A 0 2px,#B4553A 0 calc(50% - 1px),#3A2A22 0 calc(50% + 1px),#C9694B 0 calc(50% + 3px),#A84A33 0);"
    "box-shadow:0 6px 0 #6B2E1F;cursor:default;-webkit-tap-highlight-color:transparent;touch-action:manipulation;"
    "transition:transform .11s cubic-bezier(.3,1.7,.5,1),box-shadow .11s,filter .11s}"
    "#gr-wall button[aria-pressed=true]{transform:translateY(6px);box-shadow:inset 0 4px 0 rgba(0,0,0,.4),inset 0 0 0 2px rgba(0,0,0,.18);filter:brightness(.78)}"
    "#gr-wall button:focus-visible{outline:2px solid #E8FF3A;outline-offset:2px;position:relative;z-index:1}"
    ".gr-w p{margin:11px 0 0;font:500 11px/1.3 'JetBrains Mono',monospace;color:#8FA398}"
    "@media(pointer:coarse),(max-width:760px){#gr-wall{grid-template-columns:repeat(3,44px)}#gr-wall button{width:44px;height:44px}}"
    "@media(max-width:760px){.gr-w{align-items:center;margin:18px auto 0}}"
    "@media(prefers-reduced-motion:reduce){#gr-wall button{transition:none}}"
    "@media print{.gr-w{display:none}}"
)

def block():
    bricks = "".join(
        '<button type="button" aria-pressed="false" aria-label="Brick %d%s" tabindex="%d"></button>' % (r, c, 0 if (r, c) == (1, "a") else -1)
        for r in (1, 2, 3) for c in "abc")
    return ("<!-- gr-wall:start -->\n"
            "    <style>" + CSS + "</style>\n"
            '    <div class="gr-w"><div id="gr-wall" role="group" aria-label="Brick wall">' + bricks + "</div><p>It belongs in a museum</p></div>\n"
            '    <script src="/gr/loader.js" defer></script>\n'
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
    if re.search(r"title=|cursor:\s*pointer|:hover", m.group(0) if m else ""):
        print("the wall has a tooltip, a pointer cursor or a hover effect"); bad += 1
    print("failures:", bad)
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["wall"] and a[1:2] in (["on"], ["off"]): wall(a[1])
    elif a == ["audio"]: audio()
    elif a == ["check"]: check()
    else: sys.exit(__doc__)
