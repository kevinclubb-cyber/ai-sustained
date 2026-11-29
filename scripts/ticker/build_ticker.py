#!/usr/bin/env python3
"""Build data/ai-news.json: the ten biggest AI stories of the last day, for the site ticker.

Fetches the RSS and Atom feeds in sources.yml, keeps AI stories inside the window,
clusters the same story across outlets, scores and picks the top ten, then writes
data/ai-news.json. Headlines are stored exactly as the publisher wrote them.

Usage:
  python3 scripts/ticker/build_ticker.py            # fetch live, write data/ai-news.json if it changed
  python3 scripts/ticker/build_ticker.py --dry-run  # fetch live, print the result, write nothing

Exit codes: 0 = written, unchanged, or kept yesterday's file (short of stories);
            1 = crash or the result failed validation (nothing is written).
"""
from __future__ import annotations

import argparse
import calendar
import html
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import feedparser
import requests
import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CONFIG_PATH = os.path.join(HERE, "sources.yml")
OUT_PATH = os.path.join(REPO, "data", "ai-news.json")
UA = "AISustainedTicker/1.0 (+https://ai-sustained.com)"


# ---------------------------------------------------------------- config

def load_config(path: str = CONFIG_PATH) -> dict:
    with open(path, encoding="utf-8") as fh:
        cfg = yaml.safe_load(fh)
    cfg["_junk"] = [re.compile(p, re.I) for p in cfg["junk_patterns"]]
    cfg["_strip"] = [re.compile(p, re.I) for p in cfg["strip_params"]]
    words = sorted(cfg["keywords"], key=len, reverse=True)
    cfg["_kw"] = re.compile(r"\b(?:" + "|".join(re.escape(w) for w in words) + r")\b", re.I)
    cfg["_stop"] = set(w.lower() for w in cfg["stopwords"])
    return cfg


# ---------------------------------------------------------------- text and links

AI_WORD = re.compile(r"\bA\.?I\b")          # case-sensitive: "AI" or "A.I", never "said" or "Thailand"
TAGS = re.compile(r"<[^>]+>")
SPACE = re.compile(r"\s+")
TOKEN = re.compile(r"[a-z0-9]+")


def clean_text(s: str) -> str:
    return SPACE.sub(" ", html.unescape(TAGS.sub(" ", s or ""))).strip()


def stem(t: str) -> str:
    """Very light stemming so rewordings line up: sabotages / sabotage, claims / claim, trained / train."""
    for suf, keep in (("ing", 5), ("es", 4), ("ed", 4), ("s", 3)):
        if t.endswith(suf) and len(t) - len(suf) >= keep - len(suf) + 1:
            t = t[: -len(suf)]
            break
    return t[:-1] if t.endswith("e") and len(t) > 4 else t


def tokens(title: str, stop: set) -> set:
    return {stem(t) for t in TOKEN.findall(title.lower()) if t not in stop and len(t) > 1}


def same_story(a: set, b: set, cfg: dict) -> bool:
    """Jaccard overlap, or enough shared words to cover most of the shorter headline."""
    sel = cfg["selection"]
    if jaccard(a, b) >= sel["cluster_jaccard"]:
        return True
    shared = len(a & b)
    small = min(len(a), len(b)) or 1
    return shared >= sel.get("cluster_min_shared", 3) and shared / small >= sel.get("cluster_overlap", 1.1)


def jaccard(a: set, b: set) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def normalise_url(url: str, cfg: dict, resolve=None) -> Optional[str]:
    """Strip tracking parameters, follow known redirect hosts, keep https only."""
    if not url:
        return None
    url = url.strip()
    host = urlsplit(url).netloc.lower()
    if resolve and host in cfg["redirect_hosts"]:
        url = resolve(url) or url
    parts = urlsplit(url)
    if parts.scheme != "https":
        return None
    query = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
             if not any(p.search(k) for p in cfg["_strip"])]
    return urlunsplit(("https", parts.netloc.lower(), parts.path, urlencode(query), ""))


def canonical(url: str) -> str:
    p = urlsplit(url)
    return re.sub(r"^www\.", "", p.netloc.lower()) + p.path.rstrip("/")


def resolve_redirect(url: str, timeout: int = 10) -> Optional[str]:
    try:
        r = requests.head(url, allow_redirects=True, timeout=timeout, headers={"User-Agent": UA})
        return r.url
    except requests.RequestException:
        return None


# ---------------------------------------------------------------- feeds

def parse_feed(content: bytes, feed: dict, cfg: dict, resolve=None) -> List[dict]:
    """Turn one feed's bytes into normalised items. Undated or non-https items are dropped."""
    items = []
    for e in feedparser.parse(content).entries:
        tt = e.get("published_parsed") or e.get("updated_parsed")
        if not tt:
            continue
        title = clean_text(e.get("title", ""))
        url = normalise_url(e.get("link", ""), cfg, resolve)
        if not title or not url:
            continue
        items.append({
            "title": title,
            "summary": clean_text(e.get("summary", ""))[:600],
            "url": url,
            "source": feed["name"],
            "weight": int(feed["weight"]),
            "uk": bool(feed.get("uk")),
            "ai_only": bool(feed.get("ai_only")),
            "published": datetime.fromtimestamp(calendar.timegm(tt), tz=timezone.utc),
        })
    return items


def fetch_all(cfg: dict, log=print) -> List[dict]:
    items = []
    timeout = cfg["selection"]["fetch_timeout_seconds"]
    resolve = lambda u: resolve_redirect(u, timeout)
    for feed in cfg["feeds"]:
        t0 = time.time()
        try:
            r = requests.get(feed["url"], timeout=timeout, headers={"User-Agent": UA})
            r.raise_for_status()
            got = parse_feed(r.content, feed, cfg, resolve)
            log(f"  ok    {feed['name']:24s} {len(got):3d} items  {time.time() - t0:.1f}s")
            items.extend(got)
        except Exception as exc:  # one dead feed is logged and skipped, never fatal
            log(f"  SKIP  {feed['name']:24s} {type(exc).__name__}: {str(exc)[:80]}")
    return items


def fetch_hn(cfg: dict, now: datetime, log=print) -> List[dict]:
    hn = cfg.get("hacker_news")
    if not hn:
        return []
    since = int((now - timedelta(hours=max(cfg["selection"]["windows_hours"]))).timestamp())
    try:
        r = requests.get(hn["url"], timeout=cfg["selection"]["fetch_timeout_seconds"], headers={"User-Agent": UA},
                         params={"tags": "story", "query": hn["query"], "hitsPerPage": 200,
                                 "numericFilters": f"created_at_i>{since}"})
        r.raise_for_status()
        hits = [{"title": h.get("title") or "", "url": h.get("url") or "", "points": h.get("points") or 0}
                for h in r.json().get("hits", [])]
        log(f"  ok    {'Hacker News (signal)':24s} {len(hits):3d} stories")
        return hits
    except Exception as exc:
        log(f"  SKIP  {'Hacker News (signal)':24s} {type(exc).__name__}: {str(exc)[:80]}")
        return []


# ---------------------------------------------------------------- filter, cluster, score

def is_ai(item: dict, cfg: dict) -> bool:
    if item["ai_only"]:
        return True
    text = item["title"] + " " + item["summary"]
    return bool(AI_WORD.search(text) or cfg["_kw"].search(text))


def is_junk(title: str, cfg: dict) -> bool:
    return any(p.search(title) for p in cfg["_junk"])


def cluster(items: List[dict], cfg: dict) -> List[dict]:
    """Group the same story across outlets: title token overlap >= threshold, or the same canonical URL."""
    stop = cfg["_stop"]
    clusters: List[dict] = []
    for it in sorted(items, key=lambda i: (-i["weight"], i["published"])):
        it["_tok"] = tokens(it["title"], stop)
        it["_can"] = canonical(it["url"])
        home = None
        for c in clusters:
            if any(m["_can"] == it["_can"] or same_story(m["_tok"], it["_tok"], cfg) for m in c["members"]):
                home = c
                break
        if home is None:
            clusters.append({"members": [it]})
        else:
            home["members"].append(it)
    for c in clusters:
        m = c["members"]
        # Displayed item: the highest-weight outlet; ties go to whoever published first.
        c["lead"] = sorted(m, key=lambda i: (-i["weight"], i["published"]))[0]
        c["outlets"] = len({i["source"] for i in m})
        c["weight_max"] = max(i["weight"] for i in m)
        c["uk"] = 1 if any(i["uk"] for i in m) else 0
        c["newest"] = max(i["published"] for i in m)
        c["hn"] = 0
    return clusters


def mark_hn(clusters: List[dict], hn_stories: List[dict], cfg: dict) -> None:
    hn = cfg.get("hacker_news") or {}
    stop = cfg["_stop"]
    strong = [(tokens(h["title"], stop), canonical(h["url"]) if h["url"] else "")
              for h in hn_stories if h["points"] >= hn.get("min_points", 100)]
    for c in clusters:
        for tok, can in strong:
            if any((can and m["_can"] == can) or same_story(m["_tok"], tok, cfg) for m in c["members"]):
                c["hn"] = 1
                break


def score(c: dict, now: datetime, cfg: dict) -> float:
    s = cfg["scoring"]
    hours_old = max(0.0, (now - c["newest"]).total_seconds() / 3600)
    return (s["outlets_factor"] * c["outlets"] + c["weight_max"] + s["uk_bonus"] * c["uk"]
            + s["hn_bonus"] * c["hn"] - s["age_penalty_per_hour"] * hours_old)


def pick(clusters: List[dict], cap: int, target: int) -> List[dict]:
    chosen, per = [], {}
    for c in sorted(clusters, key=lambda c: -c["score"]):
        src = c["lead"]["source"]
        if per.get(src, 0) >= cap:
            continue
        chosen.append(c)
        per[src] = per.get(src, 0) + 1
        if len(chosen) == target:
            break
    return chosen


def select(items: List[dict], hn_stories: List[dict], now: datetime, cfg: dict, log=print):
    """Return (chosen clusters, window used) or (None, None) when short of the minimum."""
    sel = cfg["selection"]
    widest = max(sel["windows_hours"])
    # Inside the widest window; up to an hour "in the future" is allowed for feeds with skewed clocks.
    pool = [i for i in items if timedelta(hours=-1) <= now - i["published"] <= timedelta(hours=widest)]
    pool = [i for i in pool if is_ai(i, cfg) and not is_junk(i["title"], cfg)]
    chosen, used = [], None
    for win in sel["windows_hours"]:
        in_win = [i for i in pool if now - i["published"] <= timedelta(hours=win)]
        cl = cluster(in_win, cfg)
        mark_hn(cl, hn_stories, cfg)
        for c in cl:
            c["score"] = score(c, now, cfg)
        chosen, used = pick(cl, sel["max_per_outlet"], sel["target"]), win
        log(f"  window {win}h: {len(in_win)} AI items, {len(cl)} stories, {len(chosen)} picked")
        if len(chosen) >= sel["target"]:
            break
    if len(chosen) < sel["target"] and sel.get("relax_max_per_outlet_to"):
        relaxed = pick(cl, sel["relax_max_per_outlet_to"], sel["target"])
        if len(relaxed) > len(chosen):
            log(f"  relaxed to {sel['relax_max_per_outlet_to']} per outlet: {len(relaxed)} picked")
            chosen = relaxed
    if len(chosen) < sel["minimum"]:
        return None, None
    return chosen, used


# ---------------------------------------------------------------- output

def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def to_payload(chosen: List[dict], window: int, now: datetime, cfg: dict) -> dict:
    cap = cfg["selection"]["title_max_chars"]
    out = []
    for rank, c in enumerate(chosen, 1):
        lead = c["lead"]
        title = lead["title"] if len(lead["title"]) <= cap else lead["title"][:cap - 1].rstrip() + "…"
        out.append({"rank": rank, "title": title, "url": lead["url"], "source": lead["source"],
                    "published_at": iso(lead["published"]), "outlets": c["outlets"],
                    "score": round(c["score"], 1)})
    return {"generated_at": iso(now), "window_hours": window, "count": len(out), "items": out}


ISO_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")


def validate(p: dict, cfg: dict) -> List[str]:
    """The data contract the front end relies on. Returns a list of problems (empty = valid)."""
    errs = []
    if not isinstance(p, dict):
        return ["payload is not an object"]
    if not ISO_RE.match(str(p.get("generated_at", ""))):
        errs.append("generated_at is not ISO 8601 UTC")
    if not isinstance(p.get("window_hours"), int):
        errs.append("window_hours is not an integer")
    items = p.get("items")
    if not isinstance(items, list) or not items:
        return errs + ["items is missing or empty"]
    if p.get("count") != len(items):
        errs.append("count does not match items")
    for n, it in enumerate(items, 1):
        where = f"item {n}"
        if it.get("rank") != n:
            errs.append(f"{where}: rank is not {n}")
        t = it.get("title")
        if not isinstance(t, str) or not t.strip() or len(t) > cfg["selection"]["title_max_chars"]:
            errs.append(f"{where}: bad title")
        u = it.get("url")
        if not isinstance(u, str) or not u.startswith("https://") or "utm_" in u:
            errs.append(f"{where}: url must be https with no utm_ parameters")
        if not isinstance(it.get("source"), str) or not it["source"]:
            errs.append(f"{where}: bad source")
        if not ISO_RE.match(str(it.get("published_at", ""))):
            errs.append(f"{where}: published_at is not ISO 8601 UTC")
        if not isinstance(it.get("outlets"), int) or not isinstance(it.get("score"), (int, float)):
            errs.append(f"{where}: outlets or score has the wrong type")
    return errs


def same_items(a: dict, b: dict) -> bool:
    key = lambda p: [(i["title"], i["url"], i["source"]) for i in p.get("items", [])]
    return key(a) == key(b)


def write_if_changed(payload: dict, path: str = OUT_PATH, log=print) -> bool:
    """Write only when the stories changed, so a run with nothing new makes no commit."""
    if os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as fh:
                if same_items(json.load(fh), payload):
                    log("No change in stories: file left as it is.")
                    return False
        except (ValueError, KeyError):
            pass
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    log(f"Wrote {path} with {payload['count']} items.")
    return True


def run(items: List[dict], hn_stories: List[dict], now: datetime, cfg: dict, path: str = OUT_PATH,
        dry_run: bool = False, log=print) -> int:
    chosen, window = select(items, hn_stories, now, cfg, log)
    if chosen is None:
        log(f"WARNING: fewer than {cfg['selection']['minimum']} stories qualify; keeping the existing file.")
        return 0
    payload = to_payload(chosen, window, now, cfg)
    errs = validate(payload, cfg)
    if errs:
        log("ERROR: result failed validation, nothing written:\n  " + "\n  ".join(errs))
        return 1
    if dry_run:
        log(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0
    write_if_changed(payload, path, log)
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dry-run", action="store_true", help="print the result instead of writing it")
    ap.add_argument("--out", default=OUT_PATH)
    args = ap.parse_args(argv)
    cfg = load_config()
    now = datetime.now(timezone.utc).replace(microsecond=0)
    print(f"AI news ticker build, {iso(now)}")
    items = fetch_all(cfg)
    hn = fetch_hn(cfg, now)
    return run(items, hn, now, cfg, args.out, args.dry_run)


if __name__ == "__main__":
    sys.exit(main())
