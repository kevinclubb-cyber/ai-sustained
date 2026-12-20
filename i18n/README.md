# Translations (multi-language site)

English lives at the root, as before. Each other language is a folder of plain static
pages with the same paths: `/es/`, `/es/articles/<slug>/`, and so on. Nothing runs on
Cloudflare; `scripts/i18n.py` writes the files and they are committed like any page.

- `i18n/languages.json`: the languages. Adding French is one entry here (`"fr": {...}`).
- `i18n/<lang>/<page>.json`: one catalogue per page. Each unit is the English text
  (`src`) and its translation (`tr`), keyed by a hash of the English.
  `script` holds find/replace pairs for words that live inside a page's JavaScript.
- `i18n/<lang>/_shared.json`: script strings that recur on many pages (cookie banner, search).

## Translating a page

    python3 -I scripts/i18n.py extract es articles/<slug>/index.html   # makes the catalogue
    # fill in every "tr" (text already translated on another page is filled in for you)
    python3 -I scripts/i18n.py build es                                # writes /es/...

`build` also, between markers it owns: adds the hreflang tags and the EN/ES link in the
top bar to the English page and the translated one, sets `lang`, canonical and `og:url`,
makes relative image paths root-absolute, points internal links at the translated page
where one exists (and marks the rest `hreflang="en"`), adds the "translated with AI" note
to the footer, and writes the sitemap entries.

### Articles with a reading-depth slider

An article with the AI Slider keeps its other three versions as HTML inside JavaScript
template literals, where `extract` does not normally look. Add `"script_html": true` to
the page's catalogue (create it with a first `extract`, add the key, run `extract` again):
the text of every literal that is markup from end to end, with no `${...}` in it, then
becomes ordinary units, and `build` also localises the links inside them. A translation
that sits in a script must not contain a backtick, `${`, or a backslash the English does
not have; `build` reports any that does and counts it as missing. The slider's level names
and word counts, and any other words in plain JavaScript strings or in an SVG, still go in
`script` as find/replace pairs.

## After editing an English page

    python3 -I scripts/i18n.py check es

lists pages whose English changed. Re-run `extract` (kept translations stay), translate
the new units, `build`. Never edit files under `/es/` by hand: the next build overwrites them.

Put `translate="no"` on any element that must stay as written.

## Headers and the language toggle

The toggle is one more box (about 112px) in a header row, and translated links are longer than the English ones. `languages.json` holds the rules that keep every header whole:

- `css` (all languages, English included): the toggle itself, then one rule per kind of header that lets its row wrap when it is full: `.masthead-right` (issue pages), `.topbar` from 910px (home, articles index), `.nav-inner` from 641px (privacy, AI disclosure). Below those widths each page's own phone layout already wraps.
- a language's own `css`: widths only that language needs. Spanish switches the privacy-style header to its two-row phone layout up to 699px (its links do not fit beside the wordmark until 700px), so the sticky bar is never two rows tall.
- the Breaking header is handled in `scripts/news/news.css`: two rows up to 759px, the two optional links from 960px (both sized for Spanish, with a wrap as the fallback). In the two-row layout the toggle sits beside the wordmark (two short keys, one above the other, up to 429px), so the header is no taller than before and the lead story still fits a phone's first screen. A language's own `css` can tighten the links where its words need it (Spanish does at 350 to 359px).

When you add a language, or change a header or the words in one, load every page that has a toggle at widths from 320 to 1600 (include 601 to 1000, where headers are tightest) and check: no sideways scroll, no boxes overlapping, the wordmark not squeezed.

## Generated sections (the Breaking pages)

`/news/` is written by `scripts/build-news.py`, not by hand, so it is translated at the source
and has no page catalogues. `"generated": ["news/"]` in `languages.json` tells `i18n.py build`
to leave those pages to their own build. The same run of `python3 scripts/build-news.py` that
writes `/news/` writes `/es/news/`:

- `content/news/es/<same file name>.md`: one file per translated story. It holds only the words
  (title, hero, deck, facts, source names, why, explain, next, quote, figure labels, body), with
  lists in the same order and of the same length as the English. Links, dates, numbers, slugs
  and switches always come from the English file (`FIXED` in `build-news.py`). An audio
  recording keeps its language; `audio_words:` (title, voice, chapters) translates its labels.
- `content/news/es/_timelines.yml`: the shared timelines, same names and number of events.
- `scripts/news/config.es.json`: the Spanish labels of `config.json` (CTA, reader's pass, filter).
- `i18n/es/labels/news.json`: the template's own fixed words: exact units, patterns, find/replace
  pairs for the inline script and the JSON-LD, and how dates are written.

A story with no Spanish file has no Spanish page: its card on `/es/news/` stays English and links
to the English story. The build prints a note for each, and for any template word that still
reads the same in both languages (add it to `labels/news.json`, or to its `same` list if it is
a name). Feeds, `llms.txt`, the search index and the share pictures stay English.

## Connected pieces

A block between `<!-- ais-rel:start -->` and `<!-- ais-rel:end -->` (see `scripts/relations.py`) is not translated unit by unit. `i18n.py` lifts it out of the English page and builds it again in the page's language from `content/relations.json`, where each record carries its own `"es"` labels. Nothing to extract.

## Navigation

The site links are not translation units. `scripts/nav.py` holds each destination's words per language; `i18n.py` swaps every `<!-- ais-nav:KIND:start/end -->` block for a placeholder before extracting or translating, then writes it again in the page's language. A new language needs a column in `nav.py` (`ITEMS`, `MORE`, `WORDS`).

## Home lead and the six

The home lead and More Breaking are built per language by `scripts/home.py` and kept in `data/home-lead.json`; `i18n.py` holds the `<!-- ais-home:… -->` blocks out of the catalogue and puts the language's own block back. The six editorial links are ordinary units, but they change with the daily build, so their words are also kept in `i18n/<lang>/_home-cards.json` (a memory file: `build` falls back to it, `check` does not count its ids as new or stale).
