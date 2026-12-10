#!/usr/bin/env python3
"""Start a new Breaking story.

    python3 scripts/news.py "Headline here"

Creates content/news/YYYY-MM-DD-slug.md with the template filled in and
prints its path. Fill it in, then run: python3 scripts/build-news.py
"""
import datetime
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

if len(sys.argv) < 2 or not sys.argv[1].strip():
    sys.exit('Usage: python3 scripts/news.py "Headline here"')
title = " ".join(sys.argv[1:]).strip()
slug = re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", title.lower())).strip("-")
slug = "-".join(slug.split("-")[:9])
now = datetime.datetime.now(datetime.timezone.utc).replace(second=0, microsecond=0)
path = os.path.join(ROOT, "content", "news", f"{now:%Y-%m-%d}-{slug}.md")
if os.path.exists(path):
    sys.exit(f"Already exists: {path}")
safe = title.replace("\\", "\\\\").replace('"', '\\"')
os.makedirs(os.path.dirname(path), exist_ok=True)
with open(path, "w", encoding="utf-8") as f:
    f.write(f'''---
title: "{safe}"
slug: {slug}
published: {now:%Y-%m-%dT%H:%M:%SZ}
updated:
hero: ""            # the one number or a few words, shown huge
hero_label: ""
deck: ""            # one sentence: what happened (also the search description)
status: developing  # developing | updated | settled
single_source: false
topic: ""
facts:              # 3 to 5 plain statements, straight from the post
  - ""
sources:
  - name: ""
    url: ""
why: ""             # optional: one paragraph on why it matters (not in the LinkedIn post)
explain:            # optional: jargon, each with a short meaning
  - term: ""
    meaning: ""
next:               # optional: what to watch next
  - ""
timeline:           # optional: a name from _timelines.yml, e.g. nvidia-huang
image:              # optional: a picture in content/news/media/ (the social card works well)
image_alt: ""
image_caption: ""
audio:              # optional: an MP3 in content/news/media/ (chapters and captions go in a .json beside it)
tone:               # optional colour: butter, mint, lilac, peach or sky (left empty, the build picks one)
updates:            # newest first: - at: 2026-12-10T20:00:00Z / text: "..."
related: ""         # optional link to an editorial
# One drawn figure, optional. Uncomment one, fill it from the story's own numbers, delete the rest.
# tally:    {{title: "", parts: [{{n: 0, label: ""}}, {{n: 0, label: ""}}], note: ""}}
# range:    {{title: "", prefix: "$", low: 0, high: 0, value: 0, range_label: "", value_label: "", note: ""}}
# board:    {{title: "", down_label: "Offline", down: [""], up_label: "Still running", up: [""], note: ""}}
# quote:    {{text: "", by: "", context: ""}}
# counters: {{title: "", lanes: [{{label: "", prefix: "$", amount: 0, per: year, decimals: 2}}], note: ""}}
---

2 to 4 short paragraphs, as posted.
''')
print(path)
