#!/usr/bin/env python3
"""Checks the home lead's rules with made-up records (no files are read or written).
Run from the repository root: python3 scripts/home-check.py"""
import datetime
import importlib.util
import os
import re
import sys

spec = importlib.util.spec_from_file_location("home", os.path.join(os.path.dirname(os.path.abspath(__file__)), "home.py"))
home = importlib.util.module_from_spec(spec)
spec.loader.exec_module(home)
UTC = datetime.timezone.utc
T = lambda s: datetime.datetime.fromisoformat(s).replace(tzinfo=UTC)


def story(slug, published, updated=None, **kw):
    return dict({"slug": slug, "url": f"/news/{slug}/", "title": slug, "published": T(published),
                 "updated": T(updated) if updated else None, "status": "developing"}, **kw)


def issue(n, date):
    return {"url": f"/articles/i{n}/", "ref": f"Issue {n:03d}", "date": date, "title": f"i{n}", "card": {"deck": "d"}}


CFG = {"lead_hours": 36, "editorial_days": 14, "override": None, "pick": None, "pool": ["/articles/i1/", "/articles/i2/", "/articles/i3/"]}
ISSUES = [issue(n, d) for n, d in ((9, "2026-12-16"), (8, "2026-12-06"), (7, "2026-11-29"), (6, "2026-11-21"), (5, "2026-11-07"),
                                   (4, "2026-10-28"), (3, "2026-10-01"), (2, "2026-09-01"), (1, "2026-08-01"))]
STORIES = [story("a", "2026-12-18T17:30:00"), story("b", "2026-12-16T09:00:00"), story("c", "2026-12-16T09:00:00")]
bad = 0


def check(name, got, want):
    global bad
    ok = (got or {}).get("url") == want[0] and (got or {}).get("kind") == want[1] if want else got is None
    bad += not ok
    print("ok  " if ok else "FAIL", name, "" if ok else f"got {got}")


def pick(now, stories=STORIES, issues=ISSUES, **cfg):
    return home.choose(stories, T(now), dict(CFG, **cfg), issues)


check("a story inside 36 hours leads", pick("2026-12-19T12:00:00"), ("/news/a/", "news"))
check("at exactly 36 hours it still leads", pick("2026-12-20T05:30:00"), ("/news/a/", "news"))
check("a minute later the newest editorial leads", pick("2026-12-20T05:31:00"), ("/articles/i9/", "editorial"))
check("two stories at the same minute: the tie is settled by slug, the same way every run", pick("2026-12-16T10:00:00"), ("/news/c/", "news"))
check("a story dated in the future cannot lead", pick("2026-12-18T12:00:00"), ("/articles/i9/", "editorial"))
up = STORIES + [story("old", "2026-12-01T09:00:00", updated="2026-12-19T08:00:00")]
got = pick("2026-12-19T12:00:00", stories=up)
check("a dated update qualifies, and the newer of the two leads", got, ("/news/old/", "news"))
check("and it carries the Updated label", {"url": str(got["updated"]), "kind": "x"}, ("True", "x"))
check("a withdrawn story cannot lead", pick("2026-12-19T12:00:00", stories=[story("w", "2026-12-19T09:00:00", status="withdrawn")]), ("/articles/i9/", "editorial"))
check("a valid override wins", pick("2026-12-19T12:00:00", override={"url": "/articles/i5/", "until": "2026-12-25T00:00:00Z"}), ("/articles/i5/", "override"))
check("an expired override is ignored", pick("2026-12-26T12:00:00", override={"url": "/articles/i5/", "until": "2026-12-25T00:00:00Z"}), ("/articles/i9/", "editorial"))
check("an override with no expiry is ignored", pick("2026-12-19T12:00:00", override={"url": "/articles/i5/"}), ("/news/a/", "news"))
check("an override to an unpublished address is ignored", pick("2026-12-19T12:00:00", override={"url": "/articles/nope/", "until": "2026-12-25T00:00:00Z"}), ("/news/a/", "news"))
check("day 14: the newest editorial still leads", pick("2026-12-30T12:00:00"), ("/articles/i9/", "editorial"))
q1, q2 = pick("2027-01-15T12:00:00"), pick("2027-01-16T12:00:00")
check("a quiet day: one piece from the reviewed pool, labelled archive", q1, (q1["url"], "archive"))
check("the pool piece is not one of the six recent issues", {"url": str(q1["url"] in CFG["pool"]), "kind": "x"}, ("True", "x"))
check("and it turns with the London date", {"url": str(q1["url"] != q2["url"]), "kind": "x"}, ("True", "x"))
check("23:30 UTC in summer is already the next London day", {"url": str(pick("2027-06-01T23:30:00")["url"] == pick("2027-06-02T12:00:00")["url"]), "kind": "x"}, ("True", "x"))
check("an empty pool falls back to the newest editorial", pick("2027-01-15T12:00:00", pool=[]), ("/articles/i9/", "editorial"))
check("no records at all: no lead, and the page keeps its headline, introduction and archive link", pick("2027-01-15T12:00:00", stories=[], issues=[], pool=[]), None)
s = story("x", "2026-12-18T17:30:00", title='A "quoted" <title>', impact="", hero="50 days", hero_label="")
block = home.lead_block({"kind": "news", "url": "/news/x/", "updated": False}, [s], "en", None, ISSUES)
check("a missing meaning line or caption is left out, never written", {"url": str("lead-impact" not in block and "lead-fig" not in block), "kind": "x"}, ("True", "x"))
check("words are escaped", {"url": str("&lt;title&gt;" in block and "<title>" not in block), "kind": "x"}, ("True", "x"))
more = home.more_block({"kind": "news", "url": "/news/x/"}, [s] + [story(f"m{i}", "2026-12-10T09:00:00") for i in range(12)], "en", T("2026-12-19T12:00:00"))
check("More Breaking lists at most eight, without the lead", {"url": str(more.count("<li>") == 8 and "/news/x/" not in more), "kind": "x"}, ("True", "x"))
# the returning reader's line (20 Dec 2026)
many = [story(f"n{i}", "2026-12-10T09:00:00") for i in range(40)] + [story("upd", "2026-12-01T09:00:00", updated="2026-12-12T08:00:00"),
       story("future", "2026-12-25T09:00:00"), story("gone", "2026-12-11T09:00:00", status="withdrawn")]
back = home.back_block(many, "en", T("2026-12-19T12:00:00"), ISSUES)
times = re.search(r'data-t="([^"]*)"', back).group(1).split(" ")
flag = lambda ok: {"url": str(bool(ok)), "kind": "x"}
check("the catch-up line counts every published story, not the eight in the menu", flag(len(times) == 41), ("True", "x"))
check("a story with a dated update carries both times, so it counts once", flag(sum("," in x for x in times) == 1), ("True", "x"))
check("it starts hidden and its script only reads or removes the saved time", flag(" hidden " in back and "setItem" not in back and "getItem" in back), ("True", "x"))
check("it sends nothing and adds no event", flag(not re.search(r"gtag|dataLayer|fetch\(|sendBeacon|XMLHttpRequest", back)), ("True", "x"))
check("the menu still lists eight when the line is there", flag(home.more_block(None, many, "en", T("2026-12-19T12:00:00")).count("<li>") == 8), ("True", "x"))
home.BACK_MAX, keep = 100, home.BACK_MAX
check("too many stories for the page budget: the line is left out and the plain link stays", flag(home.back_block(many, "en", T("2026-12-19T12:00:00"), ISSUES) == "" and "/news/" in home.more_block(None, many, "en", T("2026-12-19T12:00:00"))), ("True", "x"))
home.BACK_MAX = keep
check("no stories: no line", flag(home.back_block([], "en", T("2026-12-19T12:00:00"), ISSUES) == ""), ("True", "x"))
print(bad, "failures")
sys.exit(1 if bad else 0)
