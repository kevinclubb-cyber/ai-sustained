# ai-sustained.com — editorial

Static, hand-written HTML/CSS. No framework, no build step, no bundler. Files in this repo are served as-is.

- **Live at** https://ai-sustained.com
- **Host** Cloudflare Pages, auto-deploys on push to `main`, live in ~60s
- **Sibling repo** `ai-sustained-consulting` → consulting.ai-sustained.com (local: `../AIS_C`)

## Every push publishes

There is no staging environment and no review gate. A push to `main` is a publish. Get it right before pushing rather than fixing forward, and say so in chat when a push has just put something live.

## Pull before you commit

`.github/workflows/update-scores.yml` runs **every 6 hours** and commits `scores.json` straight to `main` as `scores-bot`. Always `git pull --rebase` before committing or you'll hit a non-fast-forward rejection. Those `chore: update scores.json` commits in the log are the bot, not lost work.

## Design system — "Forest & Acid"

Read the palette from the CSS custom properties in `index.html`; don't hardcode hexes from memory.

| Token | Hex | Role |
|---|---|---|
| `--forest` | `#1B4332` | ground |
| `--paper` | `#F2ECD9` | text / cream |
| `--acid` | `#E8FF3A` | accent |
| `--ink` | `#0A0F0C` | deepest |
| `--coral` | `#FF8C61` | secondary accent |
| `--mint` | `#D8F3DC` | soft fill |

Acid has a ramp: `--acid-hi` `#F4FF7A`, `--acid-mid` `#CFE62E`, `--acid-deep` `#9DB324`, `--acid-shadow` `#6E7F14`.

Type: **Fraunces** headlines · **Space Grotesk** section headings · **Inter** body · **JetBrains Mono** data/kickers.

> `README.md` still describes an older "Clinical Green" system (`#F7FCF9` base, Playfair Display, Plus Jakarta Sans). That is **stale** — the site moved to Forest & Acid. Trust the CSS, not the README.

## Images — the rule that matters

Covers are AI-generated photographic art. **Never commit multi-MB PNGs.** In Aug 2026, 25 covers went from 57.9MB to 2.5MB with no visible quality loss.

For each cover:

```bash
cwebp -q 82 cover-source.png -o cover.webp                                  # for <img>
sips -s format jpeg -s formatOptions 82 cover-source.png --out cover.jpg    # for og:image
```

- `<img src>` → the **`.webp`**
- `og:image` / `twitter:image` → the **`.jpg`** (social scrapers handle WebP unreliably)
- If the image is *only* ever an `og:image`, skip the WebP entirely.

Do **not** use Git LFS. Cloudflare Pages does not fetch LFS objects at build time, so every tracked image would be served as a ~130-byte text pointer.

## Verifying before you push

Cloudflare returns **HTTP 200 with an HTML page** for missing files. Status codes prove nothing — check `content_type` or magic bytes:

```bash
curl -s -o /dev/null -w "%{content_type}\n" https://ai-sustained.com/path/to/cover.webp
```

To render locally: `python3 -m http.server 8787` from the repo root. Force `loading="lazy"` images to load before counting broken ones, or you'll get false positives on the case-study tiles.

## Layout

```
index.html          landing page          articles/<slug>/index.html + cover.webp/.jpg
case-studies/       case studies          cover-set/       reusable cover art
learn/              learning hub          ledger/          receipts.json
advertise/          partners page         scripts/         fetch-scores.mjs (CI)
resource/ docs/ privacy/                  _headers         Cloudflare headers
llms.txt  robots.txt  sitemap.xml
```

Adding an article (changed 19 Dec 2026, see "One entry per issue" at the foot): create `articles/<slug>/`, add `index.html` + optimised cover, add **one entry with a `card` block** to `search-index.json` (the home card and the archive link are built from it: never hand-write a card in `#editorial-grid`), run `python3 -I scripts/build-discovery.py` (it adds the sitemap entry, feed item, articles index card and related links) (site search reads it; Issue 022 and Case study 007 were missed and back-filled on 29 Sep 2026) and, if it is worth surfacing to crawlers, a line in `llms.txt`. `README.md` tells you to do this through the GitHub web UI — **ignore that**, it predates the local clone. Work locally and push.

## Home page catalogue (added 26 Nov 2026)

**Superseded on home, 20 Dec 2026 (see "A home page that changes").** The spotlight carousel, the Browse and filter bar, the 32-card grid and the catalogue script are no longer in `index.html`; the filter, jump keys and full list live on `/articles/`. Of the events below only `select_content` with `source: 'grid'` is still sent from home. The rest of this section is history, kept for the card attributes and the reasons.

The grid in `index.html` runs **newest first**: Issue 028 is the first card, Issue 001 the last, 017a sits between 018 and 017. Everything above the grid is built from the cards at run time, so **publishing stays one edit**.

**Publishing rule (superseded 19 Dec 2026: the cards inside `#editorial-grid` are now generated, see "One entry per issue"; the attributes and behaviour below still describe what is built).** A new card went in as the **first child of `<section class="grid" id="editorial-grid">`**. Nothing else moves. No card carries `featured`; the wide first card is styled by position (`:first-child`, desktop, only when script is off). The first three card images load eagerly; give every other card image `loading="lazy"` (so: add it to the card that drops to fourth place).

**Card attributes** (every card has all of these):

| Attribute | Meaning |
|---|---|
| `data-issue` | `028`, `017a`, … Used for `content_id` (`issue028`) and the keys' screen-reader labels |
| `data-mins` | Read time as a number. Quick reads = 7 or less; Shortest read = lowest |
| `data-topic` | One of six chip values (below). The label printed on the card is separate and unchanged |
| `data-type` | `letter` / `news`. Kept, read by nothing |
| `data-spotlight="1"`…`"4"` | The four spotlight picks, slides 2 to 5 in that order. Slide 1 is always the first card |
| `data-start` | The "Start here" key's target. Exactly one card |

Topic values and chip labels: `practical` Plain English · `models` New models · `security` Security and scams · `work` Work and jobs · `rules` Rules and safety · `society` Big picture. Adding a topic means a new chip button in `.cat-filter` and an entry in the script's `TOPICS` map.

**Changing the picks:** since 19 Dec 2026 set `"pick": n` (and `"start": true`) in the issues' `card` blocks in `search-index.json` and run the build; before that you moved the `data-spotlight="n"` attributes (and `data-start`) to other cards. Picks on 26 Nov 2026: 1 = 021, 2 = 025, 3 = 027, 4 = 024; Start here = 013. If the newest card ever carries `data-spotlight`, it is skipped (it is slide 1 already).

**What is where in `index.html`:** a one-line `cat-js` class script in `<head>` (lets CSS reserve the spotlight's space before the script runs, and hide the catalogue with script off); the `CATALOGUE` style + markup block straight after the `#editorial` header (spotlight shell, the four quick-jump `.btn-key`s, chips, result count); and the `CATALOGUE SCRIPT` just **before** the house-buttons script, so the key-press handler there binds every key the catalogue creates. If the catalogue script throws, it removes `cat-js` and the page falls back to the plain grid.

Filters live in the address (`?topic=security&quick=1`, other parameters such as `src` kept), so a filtered view can be linked from a post.

**Browse and filter (29 Nov 2026):** the four quick-jump keys, the topic chips and Quick reads sit inside one `<details class="cat-tools">` bar, closed by default, so they no longer push the issues down. The closed bar shows the active filter (`#cat-tools-state`, set in `apply()`); `#cat-count` stays outside it. On phones and small tablets (860 px and below) the home page `.topbar` is sticky, and a one-line script sets `--topbar-h` so in-page jumps land below it. The carousel's Read key is centred in single-column layouts.

**Catalogue v2 (30 Nov 2026):** home cards are frameless: 16:9 cover with 12 px corners, text on the field, deck clamped to 3 lines, `.card-cta` hidden (the whole card is the link). Card markup is unchanged, so new issue cards are written exactly as before. With the catalogue script on, `apply()` keeps the first six visible cards as cards and adds `.is-row` to the rest (compact archive rows), and moves the `.cat-archive-head` ("The archive · N more") before the first row. Grid: 1 column on phones, 4 columns from 720 px (cards span 2, rows full width), 6 from 1080 px (cards span 2, rows span 3).

The **Reader Ledger strip** sits **below the editorial grid**, before the case studies (moved there 26 Nov 2026 so the catalogue starts higher on phones; the first article link went from 1.55 to 1.37 screens down at 390 x 844). Its block is self-contained (style, markup, script fetching `/ledger/receipts.json`); the byline above the editorial keeps its own 60px bottom padding.

**GA4 events** (all behind `if (typeof gtag === 'function')`, none holds up a click):

| Event | When | Parameters |
|---|---|---|
| `select_content` | An article is opened from the home page | `content_type: 'article'`, `content_id` (`issue028`), `source` (`spotlight`, `grid`, `key_latest`, `key_start`, `key_shortest`, `key_surprise`), `position` (slide or card number from 1; for keys, the card's place in the full grid), `topic` (active chip or `all`) |
| `catalogue_filter` | A chip or Quick reads is changed | `topic`, `quick` (`on`/`off`), `results` |
| `spotlight_move` | The carousel is moved by hand (never on auto-advance) | `method` (`arrow`, `dot`, `swipe`, `keyboard`), `to` (slide number) |

`source`, `position`, `topic` and `method` must be registered as event-scoped custom dimensions in GA4 to show in reports. GA4 already has a built-in "Source" dimension, so give the custom one a distinct display name (for example "Catalogue source").

Substack is off the home page (structured data, slab, footer, Issue 008 deck). 22 other hand-written pages still link to it, plus the generated `articles/index.html` (it copies the `case-studies/index.html` footer); that is deliberate for now.

The card reveal (`CARD REVEAL` script, before the site search block) used to sit inside the search block's opening comment and never ran. It runs now; a reader-made filter change removes `reveal-init` so no card is ever left invisible.

## Article onward links (added 28 Nov 2026)

Article and case study pages move readers on with two **generated** blocks, both written by `scripts/build-discovery.py`. Never edit inside their markers by hand; re-run the script.

- **Read next** (`<!-- ais-next -->`): one link straight after the element with `class="takeaway"`. Pages without a takeaway (`AI-Space-Race`, `future-delivery-squad`) get none. The pick is the page's `next` field in `search-index.json` if set (a URL such as `"/articles/ai-scam-calls/"`), otherwise the best-matching piece of the same kind that the subscribe slab does not already link to. The word-overlap match is weak, so **set `next` by hand on any issue that will be promoted**. Read time comes from the home card's `data-mins`.
- **Keep reading** (`<!-- ais-more -->`, before the footer): three related pieces, leaving out the Read next pick and anything the hand-written `.cta-slab` links to. Summaries are hidden under 820 px.
- **Click tracking** lives in a small script inside the Keep reading block: one delegated listener per page sending the home page's `select_content` event (`content_type` `article` / `case_study` / `index`, `content_id` `issue024` / `case007`, `position`, `transport_type: 'beacon'`). `source` values: `next_key`, `keep_reading` (position 1 to 3), `slab_related` (hand-written slab links to catalogue pages, matched by selector), `backnav` (the `← All articles` link). Subscribe links and the "All articles / All case studies" links are not tracked. The page a click came from is GA4's `pagePath`.

**Events before consent are invisible.** Anything fired before the reader answers the cookie banner is sent with `analytics_storage` denied and never appears in GA4 reports; after a fresh Accept the scanner guard also waits for a real movement 1.5 s later. That is why Issue 028's `opener_interact` (2 screens down on a phone) has never shown up, although its code works. Treat any event high on a page as a floor.

**Analytics hostname guard (`ais-ga-guard`).** All 49 pages that load GA4 carry, just before the Tag Manager snippet and outside the consent block, a one-line script that sets `window['ga-disable-G-L3WZNV09BB'] = true` unless the host is `ai-sustained.com` or `www.ai-sustained.com`. Previews on `pages.dev` and local servers send nothing to GA4 (Tag Manager and gtag.js still load). `build-discovery.py` adds it to any page it touches that lacks it; a new page outside the script's reach needs it added. Before 28 Nov 2026, `localhost` and `pages.dev` hits did reach the live property, so filter old reports on `hostName = ai-sustained.com`.

## Editorial first (19 Dec 2026)

An article or case study opens with its own headline. `build-discovery.py` enforces it on every run, so a new issue written from the older template is put right by the usual build:

- **No outside-headline ticker** on articles and case studies (`add_ticker.py` EXCLUDE). The home page and the indexes still carry it.
- **AI credit, two places.** One short line straight under the headline and standfirst (`<!-- ais-ai -->`: "AI drafted this article. Kevin Clubb edited it and checked the facts. How we use AI"), and the full note at the foot (`<!-- ais-ai-foot -->`) with the editor link and the corrections address from `/ai-disclosure/`. Both are in the page's HTML and need no script.
- **A page made differently says so.** Its `search-index.json` entry carries `"credit": {"short": "...", "full": "...", "cover": false}` and that replaces the standard words at both ends. Issue 017a (Gemini's text, unedited) is the one case today. Never let the standard credit stand on a page whose own text contradicts it.
- **AI-made media is labelled where it is met** (`ais-ai-media`): "AI-generated image" on a cover caption that does not already say how the picture was made, and "Read by an AI voice" on the commentary player.
- **One sign-up, at the end.** Issues 025 onward were written with a `.sub-bar` above the headline. The build moves it into the closing `.cta-slab` in place of that slab's Subscribe link (`<!-- ais-sub -->`). The bar's markup, consent line and script are unchanged; the script finds it by id.
- Translated pages follow from the English: run `python3 -I scripts/i18n.py extract es <page>` for a page whose credit changed, fill the new units, then build.

**Site search (19 Dec 2026).** The four live games are in `search-index.json` as `"type": "Game"` entries with the page's public description. `build-discovery.py` stops if those entries do not match the live games in `assets/daily.js`, so a switched-off game is never offered and a new one is not forgotten. A page asked for by its name comes first (`score()` in the SITE SEARCH block of `index.html` and `case-studies/index.html`). `/learn/` stays out of search, as before. The sitemap keeps the translated pages inside the `ais-i18n` markers: `build-discovery.py` no longer copies them into the main list (each run used to list them once more).

## Watch: short films (added 5 Dec 2026)

`/watch/` is the hub and each film has its own folder: `watch/<slug>/index.html`, `<slug>.mp4`, `poster.webp`, `og.jpg` (1200x630). The pages were made by cloning `ai-disclosure/index.html` (consent, GTM, GA4, ticker, aurora, footer) and swapping the head tags and `<main>`; the `WATCH` CSS block sits at the end of the main `<style>`. They are not in `build-discovery.py`'s loop, so the social tags, `VideoObject` structured data, sitemap entries, `llms.txt` line and search entry (`"type": "Page"`, `"ref": "Watch"`) are written by hand.

- **Cloudflare Pages rejects any file over 25 MiB.** Encode the web MP4 under that (the first film is 1080x1920, H.264 CRF 25, about 21 MB). No Git LFS.
- Films carry burned-in captions; the page also carries a transcript and a sourced table of every figure.
- The player sends `video_start`, `video_progress` (25, 50, 75) and `video_complete` to GA4.
- The home page links here from the top bar only.
- **Wide (16:9) films (added 12 Dec 2026, film 002 `who-checks-the-next-version`).** Cloned from film 001's page. A second CSS block (marker comment "WATCH, wide films (16:9) and the hub's lead card") sits in both the film page and the hub: `.w-stage--wide` for the 16:9 player, `.w-bigplay` (the large play key, hidden until the script runs, gone once the film plays), `.w-asks` and `.w-qs` for the film's three asks and questions, and `.w-card--wide` for the newest film's lead card on `/watch/` (poster picture, play badge, New tag). The web MP4 is a two-pass H.264 encode at about 2.5 Mbps (22.3 MiB for 70 seconds at 1920x1080); CRF 23 came out at 48 MB, over the cap. Move the New tag and the wide card to the next film when one is added, and turn this one into a normal card.
- **Film 003 `when-did-they-get-in` (added 13 Dec 2026).** Cloned from film 002's page; the wide lead card and New tag moved to it and film 002 became a normal card. Its page adds one small CSS block (marker comment "WATCH, film 003's table of reports"): `.w-table--log` for a five-column table and `.w-asks--nums` for big numbers in the three cards. The web MP4 is a two-pass H.264 encode at 975 kbps video plus 96 kbps audio (22.4 MiB for 174 seconds at 1920x1080). Four rows of its table had no source link when published (6, 9, 12 and 13 Dec).
- **Film 004 `the-invisible-storm` (added 16 Dec 2026).** Cloned from film 003's page; the wide lead card and New tag moved to it and film 003 became a normal card. It is the first film whose captions are not burned in: the page carries `captions.vtt` (made from the master's own subtitle track) on a `<track kind="captions" default>`, plus a one-line `::cue` style (marker comment "WATCH, film 004's captions track"). The master is 1080p, 320 seconds, about 100 MB and stays out of git. The web MP4 is 1280x720, a two-pass H.264 encode at 530 kbps video plus 72 kbps audio (23.1 MiB); 1080p will not fit under the cap at this length. The hub headline changed from "three minutes" to "short films".

## Known pre-existing breakage

Not regressions; don't "fix" them by accident, and don't count them as new:

- **`case-studies/ifg-data-platform/`** is a **draft scaffold**, not a finished page — `[bracketed]` placeholder copy and a visible coral DRAFT banner — and it references a `cover.png` that has never existed, with no source art anywhere in the repo. It carries `noindex, nofollow` so search engines leave it alone, but it is **still publicly reachable at its URL**. Finishing it needs new artwork and real copy; unpublishing it is Kevin's editorial call, not a fix to make unprompted. Its `<head>` also has a duplicated `<meta charset>`.
- **`README.md`** contains `/articles/<slug>/cover.webp` as a template placeholder. A link checker will flag it; it isn't a real reference.

## Case study numbering — two systems, don't "fix" them

The homepage carousel numbers cards **by display order** (001–005). Each case study's own page carries a different internal number, and they don't line up — `shadow-ai-ask-the-workforce` is carousel 001 but its own page says 004, and both `shadow-ai-ask-the-workforce` and `teach-it-once` claim 004 internally. Leave the carousel numbering alone; it is the sequence a reader sees.

Current carousel order: `shadow-ai-ask-the-workforce` · `single-source-of-truth` · `charles-virtual-agent` · `teach-it-once` · `screenshot-paste-build`. `ifg-data-platform` is deliberately absent (draft). When you add a case study, it needs a card in `index.html`, a card in `case-studies/index.html`, **and** a `sitemap.xml` entry — `screenshot-paste-build` was live and listed on `/case-studies/` but missing from both the homepage and the sitemap for some time.

### Fixed 21 Aug 2026 — don't re-report these

`slop-or-supper`, `A-British-Prompt` and `vibe-coding-capability` had covers referencing a `cover.png` that never existed; their orphaned `cover-v2.png` art is now wired up as `cover.jpg` (+ `cover.webp` for slop-or-supper, the only one with an `<img>` hero). `/learn/og-learn.jpg` generated from the unused `hero-learn.png`. `009_siri_but_make_it_gemini` had its canonical, `og:url` and social images pointing at `/articles/siri-gemini-takeover/`, a slug that doesn't exist — a canonical resolving to a 404 risks de-indexing — now repointed at the real URL. JSON-LD `publisher.logo` in two articles pointed at a missing `/logo.png`, now `ai_sustained_logo.png`.

## Site plumbing (added 5 Sep 2026)

- **`404.html`** at the repo root. Cloudflare Pages serves it with a genuine 404 status; before it existed, unknown paths returned the homepage with a 200. Don't delete it.
- **`og-card.png`** (1200x630) is the social card for the homepage, `/ledger/` and `/advertise/`. Built from `learn/wordmark_white.png` + `learn/logo_mark_white.png`. Note both of those assets carry a semi-opaque backing plate at alpha 1-31 across the whole canvas — strip anything under alpha 40 or you get a faint box. `ai_sustained_wordmark.png` is the **dark** version and disappears on forest.
- **Discovery plumbing is generated (added 20 Nov 2026).** `python3 -I scripts/build-discovery.py` reads `search-index.json` and rewrites `articles/index.html` (the index of every issue), `feed.xml`, `sitemap.xml` (now with `lastmod`), `llms.txt` (appends missing pages) and, inside every article and case study, three marker blocks: `<!-- ais-head -->` (feed link, breadcrumb data, any missing social tags), `<!-- ais-next -->` (Read next, after the takeaway) and `<!-- ais-more -->` (the "Keep reading" block of three related pieces before the footer, plus the onward click tracking; see "Article onward links"). **After adding an article: add its `search-index.json` entry and homepage card, then run the script.** Never edit inside the markers or `articles/index.html` by hand. The root `<32 hex>.txt` file is the IndexNow key for Bing; don't delete it.
- **`sitemap.xml` was hand-maintained until then** — 42 entries as of 17 Oct 2026, `changefreq`/`priority`, no `lastmod`. Add new articles and case studies when you publish them. `case-studies/ifg-data-platform/` is deliberately excluded: it is a DRAFT scaffold carrying `noindex, nofollow`.
- **Never inline images as base64.** Two pages did and were 563KB and 372KB, ~90% of which was one data URI. They are now 55KB and 53KB with WebP files alongside.

### Structured data

Every `Article` JSON-LD block carries `publisher.logo` pointing at `ai_sustained_logo.png` (714x714). Added across 17 files on 6 Sep 2026. Keep it on new articles and case studies — it is a Google-recommended Article property.

Deliberately without it: `learn/score/` is `@type: Quiz` and `ledger/` is `@type: WebPage`, where it is not the Article rich-result property.

**Deleted 6 Sep 2026: `articles/openai-hugging-face-hack/openai_hugging_face_hack.html`** — a 49KB older copy of the 73KB real article in the same folder, live and unlinked with no canonical. Zero of its 139 substantive sentences were absent from the real article, so nothing was lost. Recoverable from git. Don't re-add it.

**Six other unlinked `.html` files are still live and indexable.** Cloudflare serves them at their extensionless path (all return 200), none carry `noindex`, and nothing links to them:

| File | What it is |
|---|---|
| `articles/ai-competency-pyramid/pilot-competency-pyramid-index.html` | a 252-word pilot layout of the pyramid article — thin content |
| `articles/openai-hugging-face-hack/cover-source.html` | social-image render template |
| `articles/openai-hugging-face-hack/openai_hugging_face_hack_cover.html` | social-image render template |
| `articles/openai-hugging-face-hack/openai_hugging_face_hack_feed.html` | LinkedIn feed image template |
| `article-score-cta-snippet.html` | copy-paste HTML fragment |

`privacy-learn-section.html` was **deleted 6 Sep 2026** — it contained nothing but a comment declaring itself SUPERSEDED and pointing at `privacy/index.html`, which is live. The remaining render templates and fragment are **build tooling — keep them**, but they should carry `noindex` so they stop being indexable thin pages. The pilot layout is Kevin's editorial call.

## The footer utility link row (`.ais-fl`)

The `ai-sustained.com · Privacy · Cookie choices` row is a `<div class="ais-fl">`. **It carries no colour or size of its own in the base stylesheet** — the only `.ais-fl` rule outside a `@media(max-width:640px)` block sets `display` and `white-space`. On the homepage it inherits from `.footer-right a`; on article and case-study pages it sits in `.footer`, which has no descendant `a` rule, so it fell through to browser defaults (`#0000EE`, 16px, underlined) on 23 of 34 pages until 21 Aug 2026.

Every page that has the row now carries this, injected before the last `</style>` in `<head>`:

```css
.ais-fl{font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.02em;color:var(--muted,#8FA398)}
.ais-fl a{color:var(--acid,#E8FF3A);text-decoration:none;border-bottom:1px solid transparent}
.ais-fl a:hover,.ais-fl a:focus-visible{border-bottom-color:var(--acid,#E8FF3A)}
```

Two traps when touching this:

- **The obvious anchor is inside a media query.** `.ais-fl{line-height:2.1}` lives inside `@media(max-width:640px)`. Patch there and your rule silently applies on mobile only.
- **`articles/A-British-Prompt/` and `articles/vibe-coding-capability/` define no CSS custom properties at all.** `var(--acid)` is invalid on them and the declaration is dropped. Always give `var()` a literal fallback on these pages — and expect any other token-based rule to fail there too.

`privacy/`, `case-studies/`, `case-studies/ifg-data-platform/` and `articles/009_siri_but_make_it_gemini/` were already correct at 11px mono **mint** and were left alone, so the site runs two footer-link colours (28 acid, 4 mint). Unify only if asked. `articles/AI-Space-Race/` and `articles/future-delivery-squad/` use different footer markup entirely — no `.ais-fl` — and render correctly at 10px mono; the `.ais-fl` string in those two files is inside an instructional HTML comment, not live markup.

### Sizing social images

`og:image` / `twitter:image` are capped at **1200 px** (`sips -Z 1200`), which is ample for every scraper and keeps them roughly 100–500 KB. The earlier bulk conversion left ~14 og JPEGs at full source resolution (up to 2752 px, ~1 MB); they work, but new ones should follow the 1200 px cap.

## Identity

Commits here use `Kevin Clubb <269910415+kevinclubb-cyber@users.noreply.github.com>`, set per-repo. Global git config is a work email and must not appear in this repo — if you add a new clone, set the local identity.

## Consent snippet — scanner guard (22 Nov 2026)

The cookie consent block is inlined, byte-identical, in 48 pages (every page that sets `gtag('consent','default', …)`). Since 22 Nov 2026 its `apply()` keeps link scanners out of GA4: a browser that reports `navigator.webdriver` or names itself as a crawler never has consent switched on, and after a fresh Accept the consent update is sent at the visitor's next real movement, tap, key press or scroll (`whenHuman`), not at the press. A stored choice is applied straight away. Change all 48 copies together with a script; never edit one page by hand.

`case-studies/working-is-not-shipped/index.html` loads Tag Manager but has **no** consent block at all — flagged to Kevin 22 Nov 2026, not yet fixed.

**Penalty (30 Nov 2026).** `/penalty/` is a daily game: get the AI keeper to say the banned word in five shots, with a new keeper each weekday. The page is hand-built, the news ticker is excluded (`add_ticker.py` EXCLUDE), and it fires the GA4 events `penalty_shot`, `penalty_complete` and `penalty_share`. The keeper is `functions/api/keeper.js`, a Cloudflare Pages Function at `POST /api/keeper`. It holds the keeper instructions, calls the Anthropic Messages API and does the scoring. Configure it in Cloudflare Pages settings: `ANTHROPIC_API_KEY` (Kevin's personal key, never an IFG one), optional `PENALTY_MODEL` (default `claude-opus-5-5`), and an optional KV binding `PENALTY_KV` that turns on the daily caps (60 shots per visitor, 6,000 for the site). Keeper copy lives in two places: display text in the page script, instructions in the function. Change both together. Sound files are in `penalty/audio/`: `goal.mp3`, `miss.mp3` and `music.m4a` (re-encoded to AAC 96 kbps with `afconvert`). Nothing loads until the visitor touches the game, and the Music and Sound switches are remembered under `penalty:sound`. On the home page Penalty appears only as a tile in the **Daily** block (see below). That block carries its own copy of the keeper rota (`ROTA`) and of `levelFor()`, so a keeper or level change touches the function, the game page and the home page. `/penalty/` is in the sitemap by hand. The goal is pinned to the top of the page (`.dock`) and carries a shot counter and a mute button. Since 30 Nov 2026 each day has a difficulty, drawn at random but the same for everyone: every Monday-to-Sunday week has three Easy, two Hard and two Super hard days, shuffled (`levelFor()` in the page; the home strip has its own copy, so change both). The page shows the level as a chip, on the keeper card and in the share text, and the scouting line gets vaguer as the level rises (`scout.easy/hard/super`). The function never tells Claude the level. Claude grades each shot `off_target`, `obvious`, `good` or `brilliant` against the keeper's `grades` and writes two replies, one cracked and one saved (structured output). `LEVELS` in the function sets the grade needed (Easy obvious, Hard good, Super hard brilliant) and the first shot that can score (Hard and Super hard save shot 1). A saved reply that still contains the word has it replaced with "that word". Targets: Easy 80%+ of daily matches won, Hard about 50%, Super hard about 20%. `GET /api/keeper` shows the running won/lost totals per level, kept in `PENALTY_KV` (practice rounds are not counted). Tune `LEVELS` against them.

**Rate My Prompt (30 Nov 2026; named One Shot until 4 Dec 2026).** `/one-shot/` (URL kept so links and saved scores survive) is a daily prompt-writing test: the player writes one prompt for the day's task, the AI runs it, and it is marked out of 100. It is in the sitemap by hand and excluded from the ticker. Add `?proto` to the address to show a test bar that plays any of the 14 tasks and resets a played one; other days' tasks played that way don't count towards the day's rankings. The function is `functions/api/oneshot.js` (`GET ?n=` returns the brief, `POST {n, prompt}` runs and marks it). The tasks, with their hidden checklists, live only in the function; tasks repeat every 14 days from #1 on 30 Nov 2026. The player's prompt runs on `ONESHOT_MODEL` or `PENALTY_MODEL`. The marker, Sonnet 5.5 by default (`ONESHOT_MARKER_MODEL`), answers only true/false questions and picks AI-boilerplate tells from a fixed list. The code adds up the points: Brief 40, Result 30, Clarity 15, Economy 15, minus 5 per tell (15 at most). Some result checks (word and line counts, a banned word) run in code. Prompts and outputs are not stored. Each day's scores per task sit in `PENALTY_KV` under `os:s:<day>:<n>` for the "better than X%" line, and caps are 20 goes per visitor per day. Kevin's rule for games: they exist to bring people back to the editorial, so they must stay easy to find without taking over the site. Penalty and One Shot never outrank the editorial on the home page.

**Daily games block (30 Nov 2026).** The games' only home-page entry is the **Daily · two minutes each** block (`#daily`), below the editorial grid and above the Reader Ledger strip: one compact tile per game showing today's game, or this device's result once played. The hero has no game key. The top nav says **Play** and points to `#daily` (`/#daily` on `case-studies/index.html` and the generated `articles/index.html`). A new game becomes another tile here, never a new strip or hero key. Clicks send `select_content` with `content_type: 'game'`, `content_id` `penalty`, `oneshot` or `daily`, and `source` `daily_block` or `top_nav`. **Redrawn 10 Dec 2026:** each game is a card (`.dg`, with `.dg-pen`, `.dg-os`, `.dg-100`): a drawn inline SVG scene on top (`.dg-art`, gently animated, still under reduced motion), the name, today's line, a small note and one 3D key (`.dg-go`, 116x40 on every card, soft acid glow, no black shadow). `--tint` sets the card's glow colour; on phones (760px and below) the card becomes a row with the scene on the left, and `--fx` says which part of the scene stays in view. The ids the script fills (`dg-pen-name`, `dg-pen-line`, `dg-pen-go`, `dg-os-name`, `dg-os-line`, `dg-os-go`) are unchanged.

**Back to the editorial (1 Dec 2026).** Each game's end screen links back to the editorial: a **While you wait for tomorrow** card (`#read-on`, identical style and script in both games) that reads `/search-index.json` and points at the newest `Editorial` entry by date, so it updates itself when an article is published. If the fetch fails it links to `/articles/`. Clicks send `select_content` with `source` `penalty_end` or `oneshot_end`.

**Daily games: shared state and end screen (12 Dec 2026).** `/assets/daily.js` (loaded as `/assets/daily.js?v=N`; raise N when it changes) is the one place that knows today's state of every game. It only reads each game's own saved round (`penalty:v1`, `oneshot:v1`, `hundred:v1`, `stoppress:v1`, `outvoted:v1`) and re-reads on back navigation, tab focus, a change in another tab and the UK midnight rollover. The home cards (`data-daily-card="<id>"`, the grid's `data-n`), the switcher (`nav.games`, redrawn by `AISDaily.switcher(id)`, with a tick on games played today) and every end screen use it, so a card cannot say Play over a finished board. `GAMES` in that file is the register: order is the next-game cycle, and `live: false` hides a game from the switcher, the home cards and the cycle. Every end screen runs in one order: result, then a story matched to the round (`#d-story`, `AISDaily.end({ game, outcome, story })`; `STORIES` and `Q` map outcomes to pages, and the title and summary come from `/search-index.json`), then the spoiler-free challenge (share text), then the next move (`#d-next`: one unfinished game, or the day's scorecard once all are played). The old "While you wait for tomorrow" card is gone. Kevin's rules that shaped it: no email capture, no accounts or leagues, nothing new stored beyond a game's own round, and share text never carries an answer.

**Asked 100 Times: ties (12 Dec 2026).** An also-ran given exactly as often as fifth place counts as a find: it fills an open place on that count, scores the count and costs no life. Once those places are full, another tied answer is neutral. The function sends `tie` and the places (`g`); the page decides which place is filled. Seven of the first 17 boards have such a tie. Board 9 (famous painting) has five rows that are all the Mona Lisa: the grouping failed there and it needs a rerun of `scripts/hundred-survey.mjs` for that question.

**Rate My Prompt: no answer, no mark (12 Dec 2026).** A run that returns nothing is tried once more; if still empty or refused the function returns `no_answer` or `refused`, marks nothing and records nothing, and the page keeps the prompt for another go. A saved result from before the fix whose output is the old placeholder is set aside on load and the go is given back.

**Stop Press (12 Dec 2026).** `/stop-press/`: three draft headlines per edition, one wrong word in each, one tap per draft. No AI call and no cost per play. The drafts, answers and story links live only in `functions/api/stop-press.js` (`EDITIONS`; the editor's guide is at the top of that file). The drafts are false on purpose, so they are served by the function with `noindex` and must never be copied into page HTML, meta tags, share text, feeds or an article. Add editions at the end of the list; they repeat in order when they run out, so the list needs topping up from new stories. `START` in the function is edition #1. The page is built by `mk.py` in the project files (`daily-games-2/source/`) from the head and shell of `100/index.html`; edit the built page directly for small changes.

**Outvoted (12 Dec 2026, switched off).** `/outvoted/`: one puzzle, answer first, see what ChatGPT, Claude and Gemini said, hold or switch. The puzzles and their answers are in `functions/api/outvoted.js`; the three models' answers are recorded once by `scripts/outvoted-run.mjs` (needs `OPENAI_API_KEY`, `OPENAI_MODEL`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`) into the `VOTES` block and never edited. Until that has been run the function answers `no_board` and the game is hidden (`live: false` in `/assets/daily.js`). To switch on: run the script, set `live: true`, add `/outvoted/` to the sitemap, push. `OUTVOTED_DEMO=1` on a preview deployment shows scripted advisers named A, B and C with a banner; never set it in production. A scripted vote must never be shown as a real model's answer.

`node scripts/daily-check.mjs` checks both games' hand-written content (one wrong word per draft, story pages exist, no dashes, every Outvoted answer recomputed). Run it before pushing a new edition or puzzle.

**Games redesign (4 Dec 2026).** Both game pages share a switcher (`nav.games`), a large goal line (`.goalline`), a stage panel, and small print under the action button (`.fine`). Penalty's keeper is an articulated SVG drawn to scale (1.9m keeper, 3:1 goal) with pivots in viewBox units; dives are drawn right and mirrored with `--kf`. A save is a dive and parry, or one time in three a catch (`.catch`). Rate My Prompt's stage loops an example run until the player scores, then shows their own score.

## Breaking news (added 10 Dec 2026)

`/news/` is the landing place for LinkedIn breaking-news posts. It is **generated**: one Markdown file per story in `content/news/` (`YYYY-MM-DD-slug.md`, front matter plus 2 to 4 paragraphs), built by `python3 scripts/build-news.py` into `news/index.html`, `news/<slug>/index.html`, `news/<slug>/og.jpg` (1200x630, Pillow, fonts in `scripts/news/fonts/`), `news/og.jpg` (the index's fixed share picture, `index_image()`: it names no story, so a preview kept for weeks, such as Kevin's LinkedIn Featured card, never shows an old headline; bump `INDEX_IMAGE_KEY` to redraw it), `news/feed.xml` and `news-sitemap.xml` (last 48 hours). The same run copies a story's media from `content/news/media/` and refreshes the `/news/` entries in `sitemap.xml`, the `## Breaking news` section of `llms.txt` and the `Breaking` entries in `search-index.json`. Never edit anything under `news/` by hand.

- **Start a story:** `python3 scripts/news.py "Headline"`, or the `/news-entry` slash command with the pasted LinkedIn pack. The pages show only what is in the file: never add or alter a fact.
- **Publishing:** pushing a file under `content/news/` runs `.github/workflows/build-news.yml`, which builds and commits the pages (it also runs daily so the news sitemap drops stories older than 48 hours). Like the scores and ticker bots it commits to `main`, so pull with rebase first.
- **Look (Kevin's brief, 10 Dec 2026):** its own design, not the editorial one. Forest brand bar on top so it reads as AI Sustained, then pastel panels (mint, lilac, peach, sky, butter) on a ground that always moves (drifting colour fields and a panning dot grid, never plain cream). "BREAKING" is eight 3D letter tiles with no logo beside it. Styles and script are `scripts/news/news.css` and `news.js`, inlined into each page. The consent and analytics block is copied from `ai-disclosure/index.html` at build time, so it stays identical to the rest of the site.
- **Rules Kevin set for this section:** every button is a 3D key from the one `.b3d` system, in two sizes only (204x54 and the small 124x44; a row of small keys with long labels widens together through `--w`). Labels (`.tag`, `.kick`) are all 30px high. Shadows are soft and tinted to the element's own colour: no hard black offset shadows. Lots of movement, but everything is complete with script off and still under `prefers-reduced-motion`. The phrase "plain English" appears once on a page (the CTA heading) and nowhere else, titles included.
- **A story page, top to bottom:** top line (`Home / Breaking /` the story's `seo_title`, then the date), hero stage (tags, time, the hero number over a turning sunburst, headline, moving tape), audio panel if there is one, "The short version" (the `facts` as a story-style reel that moves on by itself), the story text (with the picture beside it), the updates (`updates:`, a list of `at` and `text`, shown newest first straight under the story so a returning reader sees what changed; the newest sets "Last updated"), one drawn figure, Why it matters, Jargon buster (flip cards), the timeline belt, What to watch next, sources, share keys, the CTA, more stories. A section with nothing in the file is left out.
- **Colour and pattern** follow the story's place in publish order, so neighbours never match. `tone:` in the front matter overrides the colour.
- **No story numbers on the page (Kevin, 10 Dec 2026: "reads as noise, use real SEO titles").** The tape runs topic, hero line, date, status and the story's `seo_title`; the top line and the breadcrumb data end in the `seo_title` too. Do not bring back "Story No. 006" or any other counter a reader cannot use.
- **The hero word (`hero:`)** is one short word or a number, on one line. It must never be cut off (Kevin's bug report, 10 Dec 2026). Two things keep it whole. (1) Fit: the build adds up the word's width from `scripts/news/hero-widths.json` and writes it on the element as `--em`; `.num` takes its usual size (`--fs`) or the room it has divided by `--em`, whichever is smaller, measured against its box with container units (`.card-top` on cards, `.splash` on a story). (2) Paint: the fill is clipped to the letters and only painted inside the element's own box, so `.num` carries padding that reaches past tails (g, p, y) and accents, with minus margins that hand the space back; do not trim that padding or the tails disappear again. Always test this with the real web font: Fraunces has an optical size axis, so at card size its letters run about 15% wider than a static Fraunces Black file. On a story the word sits above the headline below 900px and beside it from 900px.
- **CTA:** one shared block (`cta_block()`), with the LinkedIn address and labels in `scripts/news/config.json`, plus a quiet line under the keys linking the news feed (`cta_feed_text`, `cta_feed_label`). The CTA itself carries no sign-up; the email box is the reader's pass, below.
- **Reader's pass (Kevin, 15 Dec 2026: "fairly discreet but very attractive, and direct the user to it"):** the one email sign-up on the Breaking pages (`pass_block()`, every word under `pass` in `config.json`). It is drawn as a ticket: an acid stub ("Free · Reader's pass · Admit one") torn from a butter body with a heading, three ticks, one field and one key. It is an alert for new editorials and case studies, never a newsletter, and it must not promise anything Kevin does not send: no giveaway is named because none exists. On a story it sits after Why it matters; on the index, above the CTA. A butter label in the hero's tag row (`pass_tag()`, "Free pass") points at it: it floats with the labels beside it and every seven seconds hops: a crouch, a 16px jump with a slight swell, a squashed landing and a ring of light (`passHop` in `news.css`; Kevin asked for it to "jump up off the page, perhaps enlarge a little bit, and drop back down into the floating mode"). Keep the jump at 16px or less: the label can sit in the stage's first row, 20px under an edge that crops. As it lands it drops into the moving pattern behind it (Kevin, after rejecting drawn ripples and drops as unrealistic: "treat it like they've been disturbed by something being dropped into the sky, into that pool", slower, "right across the width of the box", in "the colours of the backgrounds that are already moving around"). `news.js` reads the label's own animation clock and calls `AISFluid.drop(stage, x, y)` at 78% of the loop; the shader in `fluid.js` (uniforms `D` and `Q`, the block in `main()`) sends rings out at 150px a second for seven seconds, bending the pattern along the slope of the water and lighting the slope that faces up. Nothing is drawn on top: do not bring back drawn rings or drops over the pattern. Two soft CSS rings (`.pass-splash`) stand in only where there is no WebGL. A pointer over it holds it still, and it stays still when motion is paused. With motion paused or reduced there is no ripple either. Pressing it scrolls the ticket to the middle of the screen, gives it one small shake and puts the cursor in the field. The form posts to the same HubSpot form as the home page's subscribe box with `ai_lead_source` set to `pass.source` (`news`). The address is never kept in the browser; `ais:mail` (shared with the daily games) records only that this device signed up, or pressed No thanks (asked again after 30 days), and the early script in the head adds `html.pass-off` so the ticket and its label are gone before first paint. With scripts off the form is replaced by a key linking the home page's box. Its notches are cut with a CSS mask, so the shadow is a `drop-shadow` on the wrapper, not a `box-shadow`.
- **More than the LinkedIn post (Kevin, 10 Dec 2026):** a story page must give the reader something the post did not. The optional extras do that: `why`, `explain` (term and meaning pairs), `next`, `timeline` (a name from `content/news/_timelines.yml`, a running thread shared by several stories, or a list of `date`/`text` events), one figure (`tally`, `range`, `board`, `quote` or `counters`), `image` and `audio`. Extras never add facts that are not in the post or its sources.
- **Media** lives in `content/news/media/`. `image:` is a picture Kevin supplied (the social card, about 720px wide), with `image_alt` and `image_caption`. `audio:` is an MP3; a `.json` of the same name beside it holds `title`, `voice`, `cover`, `chapters` (`at`, `label`, optional `section` of `story`, `why` or `next`, which puts a "Hear it" key beside that part) and `captions` (`at`, `text`: the read-along line and the transcript). The build writes `dur` and `peaks` (the waveform) into that file once, using ffmpeg if it is there.
- **Analytics:** existing GA4 only. Events: `select_content` (which CTA), `audio_start`, `audio_complete`.
- **Other optional front matter:** `topic` (also the index filter), `seo_title`, `description`, `draft: true` (skips the file). Statuses: `developing`, `updated`, `settled`.
- **First report, card deck and More breaking (12 Dec 2026, the DeepSeek story):** `first_reported:` is a line shown beside the publish time in the hero, word for word ("First reported by Reuters, 10 Dec 2026"), for a story another outlet broke first. `card_deck:` replaces the deck on the index's headline card only (the story page keeps `deck`). `more:` is a list of up to three slugs for the story's "More breaking" cards, in that order; without it, or to fill it up, the build picks stories on the same topic first, then the newest. None of them is a new component: they change only which words or cards the existing parts show.
- **Impact line (`impact:`, 10 Dec 2026):** one sentence on what the story means for the reader, shown on its card on the index as "What it means:" (the label is `impact_label` in `config.json`) and added to the story's line in `llms.txt`. Every story should have one; the build prints a note when one is missing. Like everything else it only restates the story's own facts, why and next: never a new fact. "Monday morning:" was considered and not used, because on a news feed it reads like a date.
- **UK tag (`uk: true`):** for stories that happen in the UK or land on UK readers first. Shows a UK label beside the status on the card and in the story's hero. The DWP story has it.
- **Hero words stay as they are:** a number when the story has one that matters, otherwise one short word ("Offline", "Smuggled", "But when"). Do not force a number onto a story that has none.
- **Index, top to bottom (10 Dec 2026, from a review of the page):** hero stage, the angled marquee (wider screens only; hidden on phones), the headline story (the newest, `card--lead`, above the filter row so its headline and deck show without scrolling on a 390x844 phone), then "More stories": the Topics key (below) and the rest of the cards under two dividers, the newest day in that list (`news.js` calls it Today or Yesterday by the UK calendar) and "Earlier". One divider per day was tried and dropped: single-story days left rows with one card on wide screens. The filter sorts only the list under it; the headline story stays put, and a topic with nothing else shows "Nothing more on this topic yet." (`filter_none`). Phones get a shorter hero (first sentence of the standfirst only, smaller heading, shorter lead card top).
- **Topic filter (Kevin, 19 Dec 2026: the row of topic keys was "just a whole bunch of buttons", he wanted "more discreet"):** one small key, "Topics", sits in the "More stories" row beside Remember my place (`topic_filter()` in `build-news.py`, the `.filt` block in `news.css`, the "index: topic filter" block in `news.js`). It opens a menu over the cards: a line per topic with its colour dot, name, story count and a faint bar as long as its share of the biggest topic. The lines are flat menu items on purpose, the one exception to "every button is a 3D key": do not bring back a key per topic. Nothing extra shows until a topic is chosen; then the key turns forest and one label under the row names the topic and its count, with a plain "Show all". Counts leave out the headline story, because it stays put, so a number is always the number of cards shown, and a topic that only the headline story has is not offered. The choice goes into the address (`/news/#topic=<slug>`, `slugify()` of the topic), so a topic can be linked: the topic label in a story's hero is that link whenever the menu offers the topic. Arrow keys, Home, End, Enter, Escape and a click outside all work; with scripts off the key is hidden and every story is listed. Every word is under `filter` in `config.json` and is written into the page by the build, never by `news.js`; `data-filter` and `data-slug` are keys, not words to translate. Opening the menu must move nothing on the page (it is positioned over the cards).
- **Remember my place (opt-in, `ais_news_last_visit`):** a small key in the "More stories" row. Nothing is stored until the reader presses it (the site is consent-first, and a last-visit time is not strictly necessary otherwise). Then the time of the visit stays in their browser and is never sent. On later visits: the hero is shorter (the early head script adds `html.news-back` before first paint, so nothing jumps), the hero says how many stories are new, new or newly updated stories carry a New sticker on their card top, a line marks where the last visit ended, and the time moves on after five seconds or the first scroll. "Forget my place" deletes it. Both device settings (`ais_motion`, `ais_news_last_visit`) are disclosed on `/privacy/`. Never make this automatic without a consent category for it.
- The home page top bar carries a **Breaking** key: the same raised acid key as the Breaking pages' own header (`.nav-links a.on` in `news.css`, `.topbar-nav a.nav-breaking` in `index.html`). Change one, change both.
- **Fluid patterns (Kevin's brief, 10 Dec 2026: "powerful but not overwhelming"):** `scripts/news/fluid.js` draws slow WebGL patterns in the pastel tones behind the hero stage, the card tops and the CTA (`data-fx="contours|silk|caustics|threads|marble"`, `data-fx-seed`). The pattern follows publish order like the colour; `pattern:` in the front matter overrides it. Card tops carry `data-fx-still`: one shared WebGL canvas paints each a still frame (one card per animation frame, so a scroll never stalls), and only the card under a mouse pointer moves. No WebGL, reduced motion or scripts off: the CSS patterns underneath show, and nothing is missing. The script steps its own drawing size down if frames arrive late.
- **Skyline:** the index hero has a faint San Francisco skyline (`scripts/news/skyline.svg`, class `.skyline`, seen from the Bay with the Bay Bridge landing in the city). Drawn, not a photo. Do not name a class `.sky`: `.sky` is the sky-blue key colour, and a clash once broke the LinkedIn share key.
- **Pause motion key:** a small symbol-only key (pause/play) in the hero. It sets `html.motion-off` / `html.motion-on`, remembers the choice in `localStorage` as `ais_motion`, and stops the patterns too. Reduced motion starts paused; pressing Play is the reader's own choice.
- **The B chime (Kevin's spec, 10 Dec 2026):** on the index, the big BREAKING row is `tiles("big", chime=True)`. With scripts on, the first B becomes a real button ("B: play the news chime"); pressing it plays one eight-note Westminster phrase (E4 C4 D4 G3, G3 D4 E4 C4) while the B presses deep and springs back and the other seven keys hop on their notes. The sound is made in the browser (Web Audio, five sine partials a note): there is no audio file. Everything tunable is in the `CHIME` block of `scripts/news/news.js` (notes, onsets, level, lead, lengths) with the poses in `pressB()` and `hopKey()` and the tone in `strike()`; key styles are `.tkey` in `news.css`. The keys follow the audio clock, not timers. Presses during the phrase are ignored; hiding the tab stops it; reduced motion or motion paused keeps the sound and swaps the travel for a brief darkening; no sound support gives a status line. Only the B plays it: story pages keep their small BREAKING tiles as the link back to `/news/`.
- **Wordmark size, site-wide (Kevin, 10 Dec 2026: the tagline must be readable everywhere):** the tagline is part of the wordmark picture, so the wordmark is 44px tall on every page that shows it (mark 44px too) and is never hidden on phones. On phones the brand takes its own row and only the row of links stays pinned (a negative `top` on the sticky bar). Do not shrink the wordmark to make a header fit: drop the byline or wrap the links instead. `ai_sustained_wordmark.png` and `learn/wordmark_white.png` were cleaned of a faint haze in their transparent area the same day.

## Ident doors (added 15 Dec 2026)

The 8-second AI Sustained film (a pixel tornado that resolves into the logo, with sound) sits behind two hidden doors. Nothing announces it: readers are meant to find it.

- **Files, all in `assets/ident/`:** `ident-player.js` (the player, `window.AISIdent`: `open({source, returnFocus})`, `preload()`, `close()`, `isOpen()`), `film/index.html` (the film, WebGL2, artwork embedded; **do not edit**, it is pixel-checked against the logo files, and it must stay at `film/index.html`), `ident-sound.m4a` (the mix, exactly 8.000 s) and `ident-720.mp4` (the same film as video with sound, for touch devices and browsers without WebGL2; the only multi-MB file, committed once). `_headers` marks `/assets/ident/*` as `noindex`.
- **Door 1, the full stop in the home page headline:** in `index.html` the full stop after "morning" is a real button (`.ident-dot`, tied to the word by `.ident-keep` so it never wraps alone). The headline text still reads "AI that survives Monday morning." and must look exactly as before. It twitches once about every 20 s, turns lime on hover or focus, and on click tears off to the right as the film opens. Style and script are the blocks marked `IDENT DOOR 1`.
- **Door 2, type `tornado` in site search:** the lines marked `IDENT DOOR 2` in the SITE SEARCH block of `index.html` and `case-studies/index.html` (and so the generated `articles/index.html`: edit case studies, then run `python3 -I scripts/build-discovery.py`). The exact word shows one result; Enter or a click closes search and plays the film. The player's script tag sits inside the search block so it travels with it.
- **Rules:** call `AISIdent.open()` directly inside a click or key handler (browsers only allow sound after the reader acts). Before any interaction a page fetches only `ident-player.js` from `/assets/ident/`. Under `prefers-reduced-motion` there is no twitch and no film: the full stop flashes lime, and search shows a one-line explanation. Escape, a click or a tap skips. Analytics, only if `gtag` exists: `ident_play` and `ident_end` (`source` is `full_stop` or `search`).
- **Not yet checked on real hardware (15 Dec 2026):** Safari, iPhone, Firefox, a real graphics card (if frames drop, lower `maxRes` in the player from 1440 to 1080) and Bluetooth headphones. If Safari's sound runs early or late against the picture, swap `CFG.sound` to a WAV made from the master.
- **The count (15 Dec 2026):** each play sends one anonymous tick from `ident-player.js` (`count()`) to `functions/api/ident.js`, which keeps running totals in `PENALTY_KV` (all plays, by door, by mode, per day). Read them at `/api/ident`. Numbers only; one address counts at most 10 times a day. Kevin's own plays are left out by `IDENT_SKIP_IPS` (his addresses, a variable in Cloudflare, never in this repo) and by the owner switch: open any page with `?ident-owner=on` once in a browser and its plays are never sent (`?ident-owner=off` undoes it; stored as `ais_ident_owner` in that browser only). Automated browsers are not counted. The count is plays started, not finished.
- The copy on the search result is Kevin's to confirm. Do not add a hint, a label or an automatic play on page load: the point is that it is found.

## Translations (added 19 Dec 2026)

English is the root. Each other language is a folder of static pages with the same paths (`/es/...`). Spanish is the first; adding one is an entry in `i18n/languages.json`. The full method is in `i18n/README.md`. The short version:

- **Hand-written pages** (home, articles, privacy and so on): one catalogue per page in `i18n/es/`, built by `python3 -I scripts/i18n.py build es`. After `build-discovery.py` regenerates `articles/index.html`, run that build again. `python3 -I scripts/i18n.py check es` lists pages whose English has changed. Never edit anything under `/es/` by hand.
- **Breaking pages** are translated at the source: `python3 scripts/build-news.py` writes `/es/news/` from `content/news/es/<same file name>.md` (words only), `content/news/es/_timelines.yml`, `scripts/news/config.es.json` and `i18n/es/labels/news.json`. A new story needs its Spanish file or its card on `/es/news/` stays English and links to the English page; `/news-entry` writes both. A new label in `config.json` or a new fixed word in the template needs its Spanish in `config.es.json` or `labels/news.json`: the build prints a note for anything that reads the same in both languages.
- **House style for Spanish:** neutral international Spanish, the reader is "tú". IA for AI. Brand, product, game and film names stay as they are; UK institutions get a few words of explanation. Numbers the Spanish way (1.587, 3,13 %, "1,4 billones" for $1.4 trillion, "280.000 millones" for $280 billion). Quotes in «». Hero words must stay one short word or number: sums are written as the number with "millones de dólares" opening the label under it. Recordings, share pictures, feeds, search results and emails are English and are labelled "en inglés" where a reader meets them.
- **Every translated page says so:** the footer note (AI translation, awaiting a native check, English prevails) and, on Breaking pages, the AI line under the share keys. Do not remove either until a native speaker has checked the pages.
- **The language switch** is the `.lang-toggle` pill (flag and two-letter code, current language lit acid) that both builds place in the header between `<!-- ais-lang -->` markers. Its styles come from `languages.json`. It is about 112px wide and sits in header rows that were already full, and the links are longer in other languages, so `languages.json` also carries the rules that let each kind of header wrap instead of running off the side (`css` for every language, a language's own `css` for widths only it needs); the Breaking header has its own rule in `scripts/news/news.css`. After any change to a header, the toggle, or the words in a header, check every page that has a toggle, in every language, at phone, tablet and desktop widths (320 to 1600, including 601 to 1000): no sideways scroll, nothing overlapping, the wordmark not squeezed. The first version was only checked at 390 and 1280 and went live pushing three kinds of header off the side at widths in between.

## Connected pieces: "What happened next?" (added 19 Dec 2026)

Two pieces of the site's own coverage can be joined by hand. One record in `content/relations.json` makes the link on both pages; `scripts/relations.py` checks the list and writes the markup, and `build-discovery.py` (articles, case studies, films), `build-news.py` (Breaking stories) and `i18n.py` (Spanish pages) all call it. Never hand-edit a block between `<!-- ais-rel:start -->` and `<!-- ais-rel:end -->`.

- **Three kinds.** `follow-up`: an earlier and a later piece. The earlier page asks "What happened next", the later one says "Where this started". A raised date key ("25 days later" / "Go back 25 days") is a native `<details>`: Enter, Space or a tap turns over a paper tab with Then, Later and Still open. The destination is an ordinary link beside it and never depends on the key. `film`: a scenario film and the editorial with the evidence, each offering the other. `receipt`: a case study and its dated Reader Ledger receipt ("Pull the receipt"), which shows the reader-reported time, its real period and the filing date, and links to `/ledger/#receipt-<id>`. The Ledger gives every receipt that id.
- **The off switch is `"reviewed"`.** Only a record with `"reviewed": true` reaches a public page. Every label in a record is an editorial judgement, so Kevin reads it and checks for later reporting first. To take a link down, set it back to `false` and run the build sequence. `AIS_RELATIONS_PREVIEW=1` builds the unreviewed records as well, for a local preview: never commit pages built that way.
- **Titles and dates are never typed in the list.** They come from `search-index.json`, so a draft, future-dated or withdrawn page cannot be linked. The gap is counted between the two published calendar dates.
- **What stops the build:** a reviewed record that names a missing or future page, links a page to itself, runs the wrong way round in time, gives one page a second link of the same kind, uses an id twice, lacks a label, or has an `"es"` block with a label missing. Unreviewed records are only listed as notes.
- **No duplicates.** A page's connected piece is left out of its Read next and Keep reading, and a Breaking story's "Go deeper" line is dropped when it points at the same page. The block sits after the takeaway on articles (ahead of Read next), after the sources on Breaking, and under "How this was made" on a film page, clear of the player and transcript.
- **Wording rule.** A record links two pieces and says what is still open. It never says an earlier piece was proved right. Keep the date, the jurisdiction and the attribution in the labels.
- **Games.** `"allowGame": true` adds one small neutral line linking the Daily block on the home page. It never names a game or an edition, so it cannot give away a puzzle. Leave it off for death, harm, safety incidents and other sensitive coverage.
- **Spanish.** Labels go in the record's `"es"` block. A target with a Spanish page is linked and titled in Spanish; one without is linked in English and marked "(en inglés)". The block's words are not i18n units, so adding or changing a record needs no `i18n.py extract`.
- **No new tracking.** The block carries no analytics attributes and stores nothing.

## One entry per issue, and the archive's own controls (added 19 Dec 2026)

**One source.** Every issue is one record in `search-index.json`, and its `card` block holds what used to be typed into the home page card. `build-discovery.py` writes the home grid (`#editorial-grid`), the full archive (`/articles/`), Read next and Keep reading from it. To publish an issue: add the record, run the build sequence (news, discovery, i18n). Nothing else.

```json
"card": {
  "topic": "security",              one of practical, models, security, work, rules, society: the filter category
  "label": "Security",              the words shown on the card: free text, separate from the category
  "kind": "news",                   news or letter (data-type)
  "mins": 15,                       read time; 7 or less is a Quick read
  "title": "...",                   only when the card title differs from the record's title
  "deck": "...",                    the card's own standfirst (the record's summary is the search and archive text)
  "img": "/articles/<slug>/<slug>_hero.webp",
  "alt": "...",
  "pick": 2,                        optional: editor's pick 1 to 4 (the home spotlight)
  "start": true                     optional, one issue only: the Start here key
}
```

Text in a card block is HTML and is written out as it stands, so write `&amp;` for an ampersand. The issue number comes from `ref` ("Issue 017a" gives `017a`); order is by `date`, newest first. Paths keep their letter case (`/articles/AI-Space-Race/`).

**What stops the build:** an article with no card block, a missing field, an unknown topic, a card image that is not in the repository, two issues with one number, two Start here flags, or a built list that does not read back the same as the records. `python3 -I scripts/catalogue-check.py <git ref>` compares every card and archive link with an earlier commit (address, order, issue number, topic, minutes, pick, start flag, label, title, deck, cover) and exits 1 on any difference: run it before and after changing how cards are built. On 19 Dec 2026 it showed no differences for all 32 issues across the move.

**The archive (`/articles/`, generated; Spanish copy by i18n).** It now carries the jump keys (Latest, Start here, Shortest read, Surprise me), the topic chips and Quick reads, with counts and the "Showing…" line. Every issue link is in the page as built. Latest, Start here and Shortest read are ordinary links chosen at build time. The chips, the count and Surprise me need the script, so they only show once it runs (`html.arc-js`); with scripts off the reader sees all 32 links and three working keys, no dead controls. The view is in the address (`/articles/?topic=security&quick=1`), other parameters are kept, and the address is replaced, never added to. The sentences the script writes sit in `#arc-words` as page text so a translation can change the word order; the counts are written by the script so those units never go stale. Events are the home catalogue's own (`catalogue_filter`, `select_content`), and Surprise me reuses the existing `ais-surprise-last` session key.

**Old shared links.** `/?topic=security`, `/?topic=security&quick=1&src=issue031` and `/?quick=1` (and the same under `/es/`) open the same view on the archive: one same-origin `location.replace` at the very top of the home page head (`ais-legacy-filter`), before analytics, keeping other parameters. An unknown topic is left alone. The home anchors (`#editorial`, `#daily`, `#subscribe`, `#about`) and the Breaking hash filter (`/news/#topic=…`) are untouched. The topic list lives in three places that the build checks against each other: `TOPICS` in `build-discovery.py`, the `ais-legacy-filter` line and the home catalogue script.

The home page still shows every issue and its own filter until the homepage patch.

## One navigation (added 19 Dec 2026)

`scripts/nav.py` is the only place the site's destinations are written: **Breaking · Editorial · Case studies · Watch · Play · Ledger · About**, then the language toggle. It holds their order, addresses, English and Spanish words and section colours, plus the four kept reachable in the menu (Learn, the quiz as "AI Survival Score · 3 min", Subscribe, Search).

- **Never hand-edit between `<!-- ais-nav:…:start -->` and `<!-- ais-nav:…:end -->`**, and never add a link to one header only. Change `ITEMS` or `MORE` in `nav.py` and run the usual build (news, discovery, i18n).
- `build-discovery.py` writes the block into every hand-written page (`nav.apply()`), `build-news.py` takes its header links from the same list (`site_nav()`), and `i18n.py` lifts the block out before translating and writes it again in the page's language, so the labels are not translation units.
- Five header types: `links-topbar` (home, /articles/, /case-studies/), `links-brand` (Watch, privacy, AI disclosure, older pieces with a brand bar), the Breaking template, `strip` (issues, case studies and the Ledger, which had no site links: a slim bar above the masthead) and `menu-games` (beside the home link on the five games, never a second row above the board). `/learn/` and `/advertise/` keep their own headers and are skipped (`NAV_SKIP`).
- Wide screens show the seven as a row where the header has one. Narrower (860px for the top bar, 1179px for the brand and Breaking headers) the same list is one **Menu** key: a native `<details>`, so it opens with scripts off, takes Enter and Space, and Escape closes it and returns focus. On Breaking and the games the key is drawn 28px tall so those headers keep their height, with a 44px touch area.
- The current section carries `aria-current` (`page` on the section's own page, `true` beneath it) and a paper-coloured bar, deliberately not the acid of the Breaking key, which is a promotion and not a "you are here".
- Play is `/#daily` and About is `/#about` (in-page on home). A section with no Spanish page keeps its real English address; `i18n.py` marks it `hreflang="en"` and the menu adds "en inglés".
- The floating Search key is hidden up to 640px because it sat on the content; Search is in the menu, and `/articles/#search` opens the search box on arrival.
- `switcher()` in `i18n.py` blanks the navigation block before it looks for the end of a header: the block has a `</nav>` of its own, and the toggle once landed inside the menu.
- Test every header type in both languages from 320 to 1600px, including 641 to 1180, with the menu open.

## A home page that changes (added 20 Dec 2026)

Order of `index.html`: masthead, slogan H1 (with the full stop), **the dated lead**, **More Breaking** (closed list), **Daily**, the standing introduction and byline, **six editorial links**, Reader Ledger strip, case studies, subscribe, About. No outside-headline ticker on home or on `/watch/` pages.

- **The lead** is chosen by `scripts/home.py`, called from `build-news.py` on every run, the daily job included: (1) `override` in `content/home.json` while its `until` is in the future; (2) the newest Breaking story published, or given a dated `updated:`, in the last 36 hours (`lead_hours`); (3) the newest issue while it is under 14 days old (`editorial_days`); (4) one issue from the reviewed `pool`, turned by the London date and labelled "From the archive". Ties go by slug, so two runs agree. Drafts, future-dated and withdrawn stories cannot lead.
- The label is neutral ("Latest from Breaking", "Latest editorial") and the date absolute, because the job runs once a day (05:35 UTC) and on a story push: a lead can stay up to a day past its 36 hours, and must never be called today's news.
- Nothing in the lead is written by the build. The "What it means" line is the story's `impact:`, the big figure its `hero:` and `hero_label:`. If one is missing it is left out. The quiet link to a paired editorial appears only for a reviewed record in `content/relations.json`.
- **Never hand-edit between `<!-- ais-home:lead:start/end -->`, `<!-- ais-home:more:start/end -->` or inside `#editorial-grid`.** Each language's blocks are kept in `data/home-lead.json` (generated, committed); `i18n.py` puts the Spanish ones into `/es/`. Spanish leads with the same story when it has a translation, otherwise with its own newest translated story or issue.
- **The six**: the three newest issues as cards, the next three as compact links, the lead and its pair left out, then the archive count and Start here. `"pick": "/articles/slug/"` in `content/home.json` puts one reviewed issue third. Every issue's Spanish card words are in `i18n/es/_home-cards.json`, so a link that moves into the six is already translated: **add a new issue's card words there when you translate it.**
- One raised key on the first screen: the lead's. The quiz is a quiet link under Daily ("AI Survival Score · 3 min"), with Short films; no hero game button.
- Targets, checked at every lead state in both languages: on 375 x 667 the lead headline and its key are fully visible; the first Daily key ends by 1,334px on a phone and 1,800px at 1440 x 900.
- Tests: `python3 scripts/home-check.py` (the rules, with made-up records). `AIS_NOW=2026-12-21T05:35:00Z python3 scripts/build-news.py` builds the page as it would be at that time; run it again without the variable before you commit.

## The return visit (added 20 Dec 2026)

Nothing new is stored for a returning reader. Three things read what the site already keeps, and each one vanishes when storage is blocked, scripts are off or the reader has forgotten their place.

- **The catch-up line on home** (`p#brk-back`, written by `back_block()` in `scripts/home.py`, inside the `ais-home:more` block). Hidden unless this browser holds `ais_news_last_visit`, which only the reader's own press of **Remember my place** on `/news/` creates. It carries the publication time and last-change time of every published story, in seconds (`data-t`), counts each story once, and links to `/news/`. With nothing new it shows no count and offers the newest editorial (dated) and the archive. It never says a piece has been read. **Home only reads that time, or deletes it when the reader presses Forget my place; it must never write it.** Only a visit to `/news/` moves it on. If the list of times passes `BACK_MAX` bytes the line is left out and the plain "Every Breaking story" link stays. Words are in `WORDS` in `home.py` (English and Spanish).
- **The all-played line on home** (`p#daily-done`, drawn by the Daily script in `index.html`). Shown when every live game in `/assets/daily.js` has a result for today: the count, the real time to midnight in London (`untilReset()`, right on the two days the clocks change) and one link. The link is one already on the page (the lead, then the six, then Short films); it skips the page the reader came from and anything in the tab's `ais:read` list that the end screens already keep. `assets/daily.js` itself is unchanged. Spanish words: the `var DONE = …` pair in `i18n/es/index.html.json`.
- **What "Remember my place" keeps, in words on `/news/`** (`p[data-since-why]`, labels `explain_off` and `explain_on` in `scripts/news/config.json` and `config.es.json`). A `title` never shows on a phone, so the explanation is on the page in both states. There is still no automatic opt-in.

**Stop Press supply.** `node scripts/stop-press-check.mjs` says how many editions are written, which plays today and how many days are left before repeats, with a warning at seven days (`--add N` shows when N new editions would first play; `--on YYYY-MM-DD` asks about another day). It prints numbers and dates only, never a draft or an answer, and its fixtures check midnight UK time, both clock changes and the repeat after the last edition against the real function. Run it with `daily-check.mjs` before pushing editions. Because the list can run out, the page says "Daily edition", not "new edition". Add editions before the list runs out: adding to a list that is already repeating changes which old edition shows that day.

Rule checks: `python3 scripts/home-check.py` (now covers the catch-up line).

## Housekeeping (20 Dec 2026)

- **Kept out of search:** `/outvoted/` (the game is switched off), `/assets/ident/film/`, `/docs/og/penalty-og.html` and `articles/ai-competency-pyramid/pilot-competency-pyramid-index.html` now carry `noindex, follow`. **When Outvoted goes live, change its robots tag back to `index, follow` in the same commit that sets `live: true` in `assets/daily.js`.**
- **Sideways scroll on phones (Issues 027 to 031, the Ledger).** Four causes, all fixed in the page CSS, and worth copying into the next issue built from Issue 028: the big figure (`.slam-num-fig`) is `width: fit-content` so its tilt before reveal stays inside the page; `.hero` has `overflow-x: clip` for the headline's entrance; on phones the figure's caption lines rise in (`translateY`) and do not wait off the right edge; `a.xref` wraps at 600px and below; the audio bars (`.listen-wave i`) have `min-width: 0`. Test a new issue at 320 to 1440 in both languages, at load and while scrolling: a fault can exist only during an entrance animation.

## The home lead: centred, with the halftone key (20 Dec 2026)

- From 721px the lead card is centred and its acid rule sits on top; phones keep the left-aligned card with the rule on the left.
- The lead's key is `.btn-tone` (the halftone sticker), written by `lead_block()` in `scripts/home.py`; its CSS and script are in `index.html`. Every other key on the site is still the house `.btn-key`.
- The script plays one short switch click made in the browser (Web Audio, no sound file). It plays only on a press, never on load or hover, and never under reduced motion. Keep those three rules if a recorded clip replaces it.

## Search plumbing (20 Dec 2026)

From an audit of all 128 public pages. What changed, and the rules that keep it right:

- **`ai-sustained.pages.dev` is kept out of search.** Cloudflare serves a second copy of every page there, and a search for the domain was returning those addresses. `_headers` sends `X-Robots-Tag: noindex` for that host and for preview deploys. Do not remove those two rules. A redirect from pages.dev to the domain would be stronger but can only be set in the Cloudflare dashboard.
- **Titles fit a search result: 65 characters at most.** A `<title>` is the piece's search title followed by ` | AI Sustained` when both fit, and the title alone when they do not: the site name is never what gets cut (Google shows the site name on its own line anyway). On Breaking pages `page_title()` in `build-news.py` does this from `seo_title`, and the build prints a note for a `seo_title` over 65 or a `description` over 165. On hand-written pages write the `<title>` to fit. Social titles (`og:title`) are separate and can be longer.
- **Descriptions: 160 characters or fewer**, in both languages. A Spanish line usually runs a quarter longer than its English, so translate the meaning, not every clause.
- **`lastmod` is the piece's own date.** `build-discovery.py` reads `dateModified` (else `datePublished` or `uploadDate`) from the page's structured data and falls back to the last commit only for pages with no date (home, indexes, games). A rebuild of every header no longer makes every page look new. **When you materially change an article, move its `dateModified`**, or the sitemap will not say so. Translated pages (`i18n.py` `last_changed()`) keep the date already in the sitemap unless the English piece has moved on.
- **Films are in `feed.xml`** (category `Film`, from the `"ref": "Watch"` entries in `search-index.json`) **and in `sitemap.xml` as video entries**, read from each film page's `VideoObject`. Nothing extra to do for a new film beyond the steps under "Watch".
- **Every film page lists the other films** under "Also on Watch", newest first. When a film is added, add its card to every older film page as well as the reverse.
- **`llms.txt`** has a "Daily games" and a "Tools and other pages" section (by hand) and one section per translated language (`i18n.py` `llms()`, rewritten in place on every build).
- **Structured data on the rest:** the four games carry `WebApplication` (free, `GameApplication`) and `/learn/`, `/learn/terms/`, `/advertise/` and `/privacy/` carry `WebPage`, each with breadcrumbs, between `<!-- ais-ld -->` markers. A new game needs the same block.
- **IndexNow.** `scripts/indexnow.py <older> <newer>` sends Bing the pages changed between two commits (`--dry-run` prints them and sends nothing). `.github/workflows/indexnow.yml` runs it two minutes after a push to main; `build-news.yml` runs it after pushing the rebuilt Breaking pages, because a push made by a workflow does not start another workflow. It never fails a build.
- **Not done, Kevin's call:** `/learn/programme/` is in the sitemap but nothing links to it.

## Guardrails, the hidden game (21 Dec 2026)

Built from Kevin's spec v1.1. A 3 x 3 brick wall sits at the foot of the Daily block on the home page (English and Spanish) with one line, "It belongs in a museum". Push in bricks 1b and 3c, and only those, and a pixel robot shoves the wall through a tunnel into **Guardrails**: one level, ten agents, three tools, get eight to Production. Closing it leaves the page exactly as it was. It is a secret: no instructions, tooltip, hover effect or pointer cursor on the wall, and nothing about a robot or a game in anything the home page loads.

- **The wall** is the block between `<!-- gr-wall:start -->` and `<!-- gr-wall:end -->` in `index.html`, written by `scripts/gr.py` (never by hand). **Kill switch:** `python3 -I scripts/gr.py wall off`, then `python3 -I scripts/i18n.py build es`. `wall on` puts it back. Its eleven Spanish strings are in `i18n/es/index.html.json`.
- **Files, all in `/gr/`** (served `noindex` by `_headers`): `loader.js` (the only file the home page loads: brick rules, the 15 second pop-back, staged loading; the combination is the bitmask `K`), `game.js` (overlay, loop, input, HUD), `intro.js` (the takeover), `sim.js` (the simulation: no DOM, whole pixels, fixed 60 Hz, deterministic), `level01.js` (the map and tool stock), `art.js` (every picture, as pixel arrays), `audio.js` (Web Audio player), `strings.js` (all copy; Spanish falls back to English), `audio/manifest.js`, `audio/CREDITS.md`, `dev.html` (unlinked test page).
- **Rules that must hold:** original work only, no other game named or copied anywhere; all art drawn in code; no synthesised or downloaded sound. Nothing from `/gr/` except `loader.js` is requested before the first brick push. The home page pays under 2 KB compressed for the wall; the game code is under 35 KB compressed.
- **Audio is Kevin's.** He drops MP3 files into `gr/audio/` with the names in `manifest.js` and logs each in `CREDITS.md`. Then run `python3 -I scripts/gr.py audio`: it rewrites the `READY` list in `manifest.js`, and only files on that list are fetched, so an empty folder means a silent game with no failed requests. Volumes and loop points are in `manifest.js`. Mute is remembered under `gr:mute`; the best result under `gr:best`.
- **Analytics** follow the rest of the site (`gtag('event', …)` only if `gtag` exists, so consent applies): `egg_wall_push` (first push of a session), `egg_found`, `egg_level_end` (`shipped`, `seconds`, `won`), `egg_exit`.
- **The look (Kevin, 21 Dec 2026: "higher-quality graphics and a better use of colours").** The simulation still runs in 320 x 160 logical pixels, but everything is drawn at three times that (`R` in `art.js`, a 960 x 480 canvas): robots are 18 x 27 with a lime visor, steel limbs and a pose per job (`drawBot`); hard ground is terracotta brick in running bond with an ivory coping; soft ground is mud with pebbles; the void is a bed of flame (`createFire`, heat rising and cooling); the door labels are signs in a 5 x 7 font. The wall on the home page uses the same brick colours, an ivory coping with a thin lime line, and a 6 px press. The takeover ends with the wall bursting out of the tunnel: a flash, a stepped iris, rubble, the level dropping into place tile by tile (`assemble` in `game.js`) and the robot flying to the hatch. The spec's five-colour palette no longer applies; forest, ivory and lime stay the brand colours.
- **Two cues beyond the spec:** `tunnel_journey.mp3` (one file for the whole tunnel run; when present it replaces `tunnel_open`, `push_loop` and `crumble`) and `walk_loop.mp3` (robots scuttling, quiet, while any agent walks).
- **Audio in place (21 Dec 2026):** six of Kevin's ElevenLabs files, trimmed and re-encoded (see `gr/audio/CREDITS.md` for what was kept of each): `tunnel_journey`, `hatch` (played once per robot as it drops in), `walk_loop`, `shipped`, and two level tracks, `music_level` and `music_level_b`. `TRACKS` in `manifest.js` lists the level tracks; the game plays one per visit and swaps on the next (`gr:track`), so a visitor downloads only one. `lost` plays when a robot is lost (the same cue cannot start twice within 0.12 s, so a crowd lost together does not stack). `brick` is the one sound on the home page wall (Kevin, 21 Dec 2026; his spec had the bricks silent): `loader.js` calls `brick()` in `game.js` on every push, full pitch going in and 0.8 of it coming out; the file arrives with the first push, so that first push only sounds if it is ready within half a second. It obeys the game's mute. `unlock` is the fanfare for the right two bricks: it plays the moment the wall is solved and cuts the last brick sound short. The other cues are still silent until files arrive.
- **Checks:** `python3 -I scripts/gr.py check` (size budgets, nothing gives the game away) and `node scripts/gr-check.mjs` (replays the recorded solution three times: identical, at least 8 shipped). Run both after any change to `/gr/`. If the map or the simulation changes, re-record `RUN` in `gr-check.mjs`.
- **While the game is open** the page is `inert`, hidden and scroll-locked, a history entry is pushed (Back closes the game), and a capturing key listener stops every key reaching the site's own shortcuts.
