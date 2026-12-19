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

## After editing an English page

    python3 -I scripts/i18n.py check es

lists pages whose English changed. Re-run `extract` (kept translations stay), translate
the new units, `build`. Never edit files under `/es/` by hand: the next build overwrites them.

Put `translate="no"` on any element that must stay as written.
