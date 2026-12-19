---
description: Turn a pasted LinkedIn breaking-news pack into a Breaking story file
argument-hint: paste the pack (headline, body, sources)
---

Write one Breaking story file from the pack below. The pack is the only source of facts.

$ARGUMENTS

Steps:

1. Run `python3 scripts/news.py "<the pack's headline>"` and open the file it prints.
2. Fill the front matter from the pack only:
   - `title`: the verified headline, word for word.
   - `hero` and `hero_label`: the pack's key number (or a few words) and what it measures.
   - `deck`: one sentence saying what happened, 160 characters or fewer, built from the pack's own wording.
   - `facts`: 3 to 5 plain statements lifted from the pack. No jokes here.
   - `sources`: every source link in the pack, name and url. If the pack has one source, set `single_source: true`.
   - `published`: the time the post went out if the pack gives it, otherwise leave the time the script set.
   - `status`: `developing` unless the pack says otherwise.
3. Body: the pack's paragraphs and bullets as written. Drop hashtags, the "I post AI news" line and the closing question. Keep 2 to 4 short paragraphs.
4. The extras are what the reader gets here that LinkedIn did not give them. Draft them and list them for Kevin to check:
   - `why`: two or three sentences on why it matters, using only what the pack says. No new facts.
   - `explain`: 2 to 4 terms from the story a general reader may not know (for example 10-Q, export controls), each with a one or two sentence meaning. These become the flip cards.
   - `next`: the next dated beat if the pack names one.
   - `timeline`: if the story belongs to a running thread in `content/news/_timelines.yml`, set its name and add this story's event there. If a new thread is starting, leave it empty.
   - One drawn figure, only if the pack's own numbers support it (the template lists the five kinds): `tally` for two counts, `range` for a range and where a value landed, `board` for what is down and what is running, `quote` for a quote word for word, `counters` for two rates the pack states. Say in `note` where the numbers come from.
   - `image`: if Kevin supplies a picture (the social card is ideal), save it in `content/news/media/` at about 720px wide and set `image`, `image_alt` and `image_caption`. Never use a picture he did not supply.
   - `audio`: if Kevin supplies an MP3, save it in `content/news/media/` and set `audio` to the file name. Chapters, captions and cover art go in a `.json` with the same name beside it: `title`, `voice`, `cover`, `chapters` (`at` in seconds, `label`, and optionally `section`: `story`, `why` or `next` to put a "Hear it" key beside that part of the page) and `captions` (`at`, `text`). Captions must be the words spoken, nothing else. The build adds the length and waveform itself.
5. Rules: never add, remove or alter a fact, number, name, date or quote. Do not fill gaps from memory or the web. If something needed is missing (a source link, the key number), leave the field empty and tell Kevin. British spelling. No em dashes.
6. Spanish copy: write `content/news/es/<the same file name>` with the words only (title, seo_title, hero, hero_label, deck, card_deck, impact, description, topic, facts, source names, why, explain, next, quote, figure labels, body), lists in the same order and length as the English. No links, dates, slug or status: those come from the English file. Follow the Spanish house style in CLAUDE.md ("Translations"), reuse the topic names already in `content/news/es/`, and translate what the English says, nothing more. If the story joins a shared timeline, add the same event to `content/news/es/_timelines.yml`.
7. Run `python3 scripts/build-news.py`, then show Kevin the file paths, the page paths (`news/<slug>/index.html` and `es/news/<slug>/index.html`) and anything left empty. Do not commit or push: Kevin does that.

For an update to a live story: add one item at the top of `updates:` (`at` and `text`), set `updated:` to the same time, set `status: updated`, add the same item (its `text` only) at the top of `updates:` in the Spanish file, and run the build.
