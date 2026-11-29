"""Tests for build_ticker.py against saved fixture feeds. No live network.

Run: python3 -m unittest scripts/ticker/test_build_ticker.py
"""
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_ticker as bt  # noqa: E402

NOW = datetime(2026, 11, 30, 6, 5, tzinfo=timezone.utc)
FIX = os.path.join(HERE, "fixtures")
FEEDS = {
    "guardian.xml": {"name": "The Guardian", "weight": 3, "uk": True, "ai_only": True},
    "verge.xml": {"name": "The Verge", "weight": 2, "uk": False, "ai_only": True},
    "techcrunch.xml": {"name": "TechCrunch", "weight": 2, "uk": False, "ai_only": True},
    "bbc.xml": {"name": "BBC News", "weight": 3, "uk": True, "ai_only": False},
}


def quiet(*_a, **_k):
    pass


def load_items(cfg, only=None):
    items = []
    for fn, feed in FEEDS.items():
        if only and fn not in only:
            continue
        with open(os.path.join(FIX, fn), "rb") as fh:
            items += bt.parse_feed(fh.read(), feed, cfg)
    return items


class TickerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cfg = bt.load_config()

    def build(self, items, hn=()):
        chosen, window = bt.select(items, list(hn), NOW, self.cfg, quiet)
        self.assertIsNotNone(chosen, "fixtures should give enough stories")
        return bt.to_payload(chosen, window, NOW, self.cfg)

    def test_duplicate_story_across_three_outlets_clusters_to_one(self):
        p = self.build(load_items(self.cfg))
        astra = [i for i in p["items"] if "Astra" in i["title"]]
        self.assertEqual(len(astra), 1)
        self.assertEqual(astra[0]["outlets"], 3)
        self.assertEqual(astra[0]["source"], "The Guardian")   # highest-weight outlet is displayed
        self.assertEqual(p["items"][0]["title"], astra[0]["title"])  # covered by three, so it ranks first

    def test_said_does_not_match_ai(self):
        p = self.build(load_items(self.cfg))
        titles = " | ".join(i["title"] for i in p["items"])
        self.assertNotIn("trains will run on time", titles)
        self.assertNotIn("Thailand", titles)
        self.assertIn("UK AI Security Institute publishes model test results", titles)
        self.assertIn("Hospital trial uses machine learning to read scans", titles)
        self.assertFalse(bt.AI_WORD.search("Minister said it"))
        self.assertTrue(bt.AI_WORD.search("An AI rule"))

    def test_deals_headline_is_dropped(self):
        p = self.build(load_items(self.cfg))
        self.assertFalse(any("40% off" in i["title"] for i in p["items"]))
        self.assertTrue(bt.is_junk("Best AI laptops to buy this Black Friday: 40% off", self.cfg))

    def test_fewer_than_six_stories_keeps_the_old_file(self):
        items = load_items(self.cfg, only={"bbc.xml"})  # two AI stories only
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "ai-news.json")
            with open(path, "w") as fh:
                fh.write('{"sentinel": "yesterday"}')
            code = bt.run(items, [], NOW, self.cfg, path, log=quiet)
            self.assertEqual(code, 0)
            with open(path) as fh:
                self.assertEqual(json.load(fh), {"sentinel": "yesterday"})

    def test_links_are_https_without_tracking(self):
        p = self.build(load_items(self.cfg))
        for i in p["items"]:
            self.assertTrue(i["url"].startswith("https://"))
            self.assertNotIn("utm_", i["url"])
        self.assertFalse(any("insecure" in i["url"] for i in p["items"]))
        self.assertIsNone(bt.normalise_url("http://example.com/a", self.cfg))
        self.assertEqual(bt.normalise_url("https://x.com/a?utm_source=z&id=3&ref=feed", self.cfg), "https://x.com/a?id=3")

    def test_headlines_are_kept_exactly(self):
        # Entities are decoded, nothing else is touched, and the stored title matches the parsed one.
        parsed = [i["title"] for i in load_items(self.cfg, only={"guardian.xml"})]
        self.assertIn("Publishers sue AI start-up over training data & licensing", parsed)
        p = self.build(load_items(self.cfg))
        self.assertTrue(set(i["title"] for i in p["items"]) <= set(i["title"] for i in load_items(self.cfg)))

    def test_fills_ten_relaxing_to_three_per_outlet_when_short(self):
        p = self.build(load_items(self.cfg))
        self.assertEqual(p["count"], 10)
        counts = {}
        for i in p["items"]:
            counts[i["source"]] = counts.get(i["source"], 0) + 1
        self.assertLessEqual(max(counts.values()), 3)   # 3 only through the relaxed fallback
        self.assertEqual(bt.validate(p, self.cfg), [])

    def test_strict_cap_holds_when_relaxing_is_off(self):
        cfg = dict(self.cfg, selection=dict(self.cfg["selection"], relax_max_per_outlet_to=None, minimum=1))
        chosen, _ = bt.select(load_items(cfg), [], NOW, cfg, quiet)
        counts = {}
        for c in chosen:
            counts[c["lead"]["source"]] = counts.get(c["lead"]["source"], 0) + 1
        self.assertLessEqual(max(counts.values()), 2)

    def test_hacker_news_points_lift_a_story(self):
        items = load_items(self.cfg)
        base = {i["title"]: i["score"] for i in self.build(items)["items"]}
        hn = [{"title": "Mistral raises new round at higher valuation", "url": "", "points": 450}]
        lifted = {i["title"]: i["score"] for i in self.build(load_items(self.cfg), hn)["items"]}
        t = "Mistral raises new round at higher valuation"
        self.assertAlmostEqual(lifted[t] - base[t], self.cfg["scoring"]["hn_bonus"], places=3)

    def test_second_run_with_no_new_stories_writes_nothing(self):
        items = load_items(self.cfg)
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "ai-news.json")
            self.assertEqual(bt.run(items, [], NOW, self.cfg, path, log=quiet), 0)
            first = os.path.getmtime(path)
            with open(path) as fh:
                before = fh.read()
            later = NOW.replace(minute=35)
            self.assertFalse(bt.write_if_changed(bt.to_payload(*bt.select(load_items(self.cfg), [], later, self.cfg, quiet), later, self.cfg), path, quiet))
            with open(path) as fh:
                self.assertEqual(fh.read(), before)
            self.assertEqual(os.path.getmtime(path), first)

    def test_reworded_headlines_of_the_same_story_cluster(self):
        stop = self.cfg["_stop"]
        a = bt.tokens("Anthropic rejects claims that Claude sabotages coding work tied to AI development", stop)
        b = bt.tokens("Anthropic denies that Claude is \u2018trained to sabotage work\u2019", stop)
        self.assertTrue(bt.same_story(a, b, self.cfg))

    def test_unrelated_stories_do_not_cluster(self):
        stop = self.cfg["_stop"]
        pairs = [("OpenAI counter-sues Apple over alleged theft of trade secrets", "Apple delays Siri overhaul again"),
                 ("Anthropic adds memory to Claude for all paid plans", "Anthropic denies that Claude is trained to sabotage work"),
                 ("Nvidia chip exports to China face fresh limits", "Mistral raises new round at higher valuation")]
        for x, y in pairs:
            self.assertFalse(bt.same_story(bt.tokens(x, stop), bt.tokens(y, stop), self.cfg), (x, y))

    def test_validation_rejects_a_bad_file(self):
        bad = {"generated_at": "yesterday", "window_hours": 24, "count": 1,
               "items": [{"rank": 1, "title": "x", "url": "http://a.com/?utm_source=x", "source": "S",
                          "published_at": "2026-11-30T00:00:00Z", "outlets": 1, "score": 1.0}]}
        errs = bt.validate(bad, self.cfg)
        self.assertTrue(any("generated_at" in e for e in errs))
        self.assertTrue(any("https" in e for e in errs))


if __name__ == "__main__":
    unittest.main()
