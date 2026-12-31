# ripixel.co.uk

> “Why use a static site generator when you can just... y'know... write the HTML yourself?”
>
> *— Past Me, before [Skier](https://github.com/ripixel/skier)*

---

## Wait, what changed?

Once upon a time, this repo was a shrine to DIY static site generation: hand-rolled scripts, copy-pasted partials, and a stubborn refusal to use “real” tools.
But then Skier came along—minimal, modular, and just as allergic to bloat as I am. Now, all the build magic happens in [Skier](https://github.com/ripixel/skier), and this repo is just the content, templates, and a sprinkle of config.

---

## How does it work now?

- **Build pipeline?**
  All the heavy lifting is handled by Skier’s built-in tasks: pages, blog, feeds, static assets, CSS, you name it.
  The pipeline is defined in [`skier.tasks.cjs`](./skier.tasks.cjs)—open it up and you’ll see exactly what happens, in what order, and why.
- **Templates & partials?**
  Still Handlebars, still easy.
  All the HTML lives in `/pages` and `/partials`, just like before (but now with more sanity).
- **Content?**
  Markdown and HTML. That's it.
  Blog posts and other items are in `/items`
- **Assets?**
  Static files go in `/assets` and get copied over.
  CSS is bundled and minified for you.
  No more “did I forget to copy favicon.ico?” moments.

---

## Building & Deploying

- **Build:**
  `npm run build` builds both sites (via Skier); `npm run build:corporate` / `npm run build:personal` build one.
- **Preview locally:**
  Use your favorite static server, e.g. `npx serve public` (or `npm run serve:personal`).
- **Deploy:**
  Hosted on Firebase Hosting, two targets (`corporate` → www.ripixel.co.uk, `personal` → james.ripixel.co.uk; see `.firebaserc`).
  There is no CI: nothing deploys on merge. The box (Jarvis) deploys with
  `~/jarvis/scripts/deploy_site.sh ripixel-website [corporate|personal|all]`, which pulls `master`,
  runs `npm ci` and the build (`FITNESS_DATA_SOURCE=live` for `personal`), runs
  `firebase deploy --only hosting:<target>`, and checks the site answers 200. Releases are atomic,
  so a failed build or deploy leaves the site as it was. Docs: `jarvis/docs/deploys.md`.
- **Preview channels:**
  `deploy_site.sh ripixel-website <target> --preview` deploys the current `master` to the Firebase
  preview channel `box` (`--preview=<name>` for a named one; both expire after 7 days) and prints the URL.
  From a laptop: `npx firebase hosting:channel:deploy <name> --only <target>`.
- **Releases:**
  Versions are no longer tagged by CI. When a bump is wanted, run `npm run release`
  (`commit-and-tag-version`, the maintained fork of `standard-version`: bumps `package.json`, writes `CHANGELOG.md`, commits and tags) and push the
  commit and tag like any other change. The `/changelog` page and its "vX.Y.Z" are rendered from
  `CHANGELOG.md` at build time, so between releases the site simply shows the last release.

---

## Fitness data

The `/life` fitness section is built from the FitGlue showcase export: a set of
JSON files on a public bucket (`index.json`, `activity/<slug>.json`,
`roundup/<key>.json`, `events.json` — the contract is in `jarvis-memory/specs/ripixel-website/fitness-zine.md`).
`tasks/fitness-fetch.mjs` runs early in the personal pipeline and exposes:

| global | shape |
|---|---|
| `fitnessIndex` | the `index.json` object (`profile`, `streaks`, `activities[]`, `roundups[]`); an empty skeleton when unavailable |
| `fitnessActivities` | full `activity/*.json` objects, newest first, each with its index entry attached as `indexEntry` |
| `fitnessRoundups` | full `roundup/*.json` objects, newest first |
| `fitnessEvents` | the `events.json` object (the Fitness calendars, see below), or `null` when the source has none |
| `fitnessUnavailable` | `true` when no source could be read |
| `fitnessSource` | `live` \| `cache` \| `fixtures` \| `none` |

Sources are tried in order **live → `.cache/fitness/` → `fixtures/fitness/` → empty**.
Live is tried twice, the second time with a longer timeout. Without a forced source
the build never fails because of fitness data; the task logs one line saying which
source it used. A **forced** source that fails fails the build, so the box's deploy
(`FITNESS_DATA_SOURCE=live`) leaves the live site as it was instead of publishing
one with no activities. The live fetch writes everything it downloads into
`.cache/fitness/` (gitignored) and sends `If-None-Match` on later runs, so an
unchanged file costs a 304.

| env var | effect |
|---|---|
| `FITNESS_DATA_SOURCE=live\|cache\|fixtures` | force one source and skip the fallback chain (a forced source that fails fails the build). CI and preview builds should set `fixtures`. |
| `FITNESS_DATA_BASE` | base URL of the export; default `https://storage.googleapis.com/fitglue-server-prod-showcase-assets/site/james`. `FITNESS_DATA_BASE_URL` is accepted as an alias. |

- Refresh the cache from the bucket: `npm run fitness:refresh` (or just build; a normal `npm run build:personal` refreshes it too).
- Build offline from the committed sample: `FITNESS_DATA_SOURCE=fixtures npm run build:personal`.
- `fixtures/fitness/` is a copy of the S0 reference fixtures (three activities, one roundup); keep it in sync with the contract, not with the bucket.
- Tests: `npm test` (`node --test`, no extra dependencies).

`tasks/fitness-life.mjs` runs straight after the fetch and turns those globals into one
pre-formatted `fitnessLife` global for `personal/pages/life.html` — the week strip, the
latest six activity cards, the roundup teaser, the totals/streaks/PB block and the "on the
calendar" block. All formatting lives in that task (it is data, not markup); the
`fitness-*` partials only loop and test.

**Shared by the /life pages: one tag per activity.** `tasks/fitness-theme.mjs` is the site's
one taxonomy: `run`, `ride`, `spin`, `hybrid`, `class`, `strength`, `pilates`, `yoga`, `walk`,
`other`, plus an independent `isRace` marker (a Race badge on top of the tag; a race keeps its
sport's ink). The FitGlue export's per-activity `tag` / `isRace` win (an older export's
`hyrox` reads as `hybrid`); without them `siteTagOf`
decides from type, title and sets. `assemble` (fitness-fetch) stamps the answer on every
activity file, its `entry` and its index entry, and every colour, label, glyph, filter chip and
per-type stat reads it through `tagOf` / `themeOf` (never from the raw `activityType`; calendar
entries with no activity yet use `tagOfTitle` in life-clock over the same keys).
`personal/assets/styles/main/fitness-types.css` gives each tag an ink as
`.fit-type--<tag>` → `var(--type)` / `var(--type-on)` / `var(--type-text)`; colour anything about a session with
those rather than the page's section ink. `tasks/fitness-records.mjs` turns FitGlue's raw PR
keys (`fastest_5k`, `leg_press_heaviest_weight`, `hybrid_race_hyrox_wall_balls`) into display
names and merges PR lists into the current record per key.

**On the calendar.** `events.json` in the same bucket is James's *Fitness Events* (races and
one-offs, next 120 days) and *Fitness Regular* (recurring sessions, next 21 days) Google
calendars, exported by the box (`jarvis/scripts/fitness_calendar_export.py`, every 30 min
with the site rebuild). The fetch exposes it as `fitnessEvents` (`{generatedAt, events[]}`,
each entry `calendar: events|regular`, `kind: race|other|class|session`, ISO `start`/`end`,
`allDay`, `location`, `description`); `fixtures/fitness/events.json` is the sample. The life
page shows **next up** (the next five from the events calendar, with a countdown and a
RACE/EVENT stamp — the Events calendar only, the big things) and **this week** (Monday to
Sunday: a day is *active* when an activity was actually logged on it, whatever was planned;
still-to-come entries from both calendars show as *planned*; a past day with neither is a
rest day). Past calendar entries are never shown; with nothing upcoming or logged this week
the section is omitted. The hand-written
`events` in `personal/items/life/fitness.json` are used only when `events.json` is
unavailable. The same file carries `past`: every Fitness Event since 2025 that already
happened (no locations); the roundups name their races from it (below).

**Roundup highlights.** `tasks/fitness-highlights.mjs` walks every activity once and finds the
*moments*: Hyrox race weekends, calendar races and big days out (the name from
`events.json` `past`, the numbers from that day's activity: "Yorkshire Marathon", not
"Morning Run"), parkruns (position, PB, first visit, milestone number), PBs that beat an earlier
record, the longest run and heaviest session yet, firsts, lifetime milestones and weekly streaks.
`tasks/fitness-roundup-story.mjs` picks a period's moments (plus its own facts: days in a row,
busiest week/month) and builds each period's layout: a week's seven days, a month's wall
calendar and week bars, a year's month columns and race calendar, covers, photos and routes.

Downstream tasks can page over the globals directly (`generatePaginatedItemsTask({ dataVar: '${fitnessActivities}', ... })`); no JSON needs writing to disk.

### Pages, feed and OG images built from it

Every page and the feed are rendered by Skier builtins; the site's own tasks only shape
globals (and draw the OG images). The render configuration is `tasks/life-pages.mjs`.

| data task (custom) | global | rendered by (Skier) | output |
|---|---|---|---|
| `tasks/fitness-og-images.mjs` | `fitnessOgImages`, `fitnessYearDecks` | — (sharp, see below) | `/life/share/<kind>/<id>/landscape-<background>.(jpg\|png)` — each page's OG image; `/life/share/roundup/year-<YYYY>/story-NN.png`, `reel.mp4`, `story-N.mp4` — the year reel's cards, Reel cut and Story parts (`tasks/fitness-year-share.mjs`, Remotion) |
| `tasks/fitness-activity-views.mjs` | `fitnessActivityPages` | `generateDataPagesTask` + `personal/templates/activity.html` | `/life/activity/<slug>` |
| `tasks/fitness-event-views.mjs` | `fitnessEventPages` | `generateDataPagesTask` + `personal/templates/event.html` | `/life/event/<slug>` — one page per race weekend (several races at one event within a few days) |
| `tasks/fitness-roundup-views.mjs` | `fitnessRoundupPages` | `generateDataPagesTask` + `personal/templates/roundup.html` (`rl-week`, `rl-month`, `rl-year` partials) | `/life/roundup/<key>` — a week, a month and a year are three layouts, each led by its highlights |
| `tasks/fitness-roundup-views.mjs` | `fitnessRoundupsIndex` | `generatePagesTask` + `personal/pages/life/roundups.html` | `/life/roundups` — one stream newest first: a year leads its year, a month its weeks |
| `tasks/fitness-sessions.mjs` | `fitnessSessionsPages` | `generateDataPagesTask` + `personal/templates/sessions.html` | `/life/sessions[/<n>]`, `/life/sessions/<tag>[/<n>]` — every session newest first, 60 a page; JS loads the next page on scroll, the pager works without it |
| `tasks/fitness-feed-items.mjs` | `fitnessFeedItems` | `generateFeedTask` (Atom only) | **`/life/feed.xml`** — activities and roundups interleaved newest first, 50 entries |

The sitemap is Skier's `generateSitemapTask` with `trailingSlash: false`.

**Feed.** `https://james.ripixel.co.uk/life/feed.xml`. Each entry is the page title, its
link, a plain-text summary (headline numbers for an activity, the totals line plus the AI
summary for a roundup), `published` (activity start / roundup generation time) and
`updated`. `/life`, the activity pages and the roundup pages advertise it with
`<link rel="alternate" type="application/atom+xml">`. The thoughts feeds (`/rss.xml`,
`/atom.xml`, `/json.json`) are unchanged and separate.

**OG images.** Every activity, race weekend and roundup page gets a pre-rendered 1200×630
card as its `og:image`:

- `tasks/fitness-og-models.mjs` — what goes on each card, from the pages' own view models:
  `event` (a race weekend: every race's total, division, PB badge or gap), `race` (Hyrox:
  interleaved runs/stations with per-segment avg HR, ranks, PB or vs PB), `parkrun` / `run`
  (distance, time, pace, km splits, route; the parkrun PB or the gap to it), `strength`
  (Hevy: sets, volume, top sets, the session's PBs as the badge), `other` (rides, walks,
  classes: the four numbers and the route) and `roundup` (totals, calendar heatmap, the
  period's notables).
- `scripts/fitness-og-cards.mjs` — the drawing (SVG). Two looks: his photo full bleed under an
  ink scrim, or the activity tag's riso ink as the ground (`TYPE_INKS` in
  `tasks/fitness-theme.mjs`, kept equal to `fitness-types.css` by a test), with the zine
  frame, Anton and JetBrains Mono either way.
- `tasks/fitness-og-images.mjs` — background, rendering, cache. The photo when there is one
  (a race weekend leads with a collage of its races' photos), else the ink; when a photo
  cannot be fetched the next one is tried (up to three for races and race weekends), then
  the ink card. Photo cards are JPEG (`landscape-photo-N.jpg`, `landscape-collage.jpg`), ink
  cards palette PNG (`landscape-ink.png`). The same task renders the year reel
  (`tasks/fitness-year-share.mjs` `renderYearDeck`), shown on the year roundup
  (`personal/partials/yr-share.html`); see **The year reel** below.

Rasterising is in-process with [`sharp`](https://sharp.pixelplumbing.com/) (a
devDependency); the Anton / JetBrains Mono faces come from the `@fontsource` packages and are
unpacked to `.cache/fonts/` for fontconfig on first use. Every card is cached in `.cache/og/`
under its published path, keyed by a hash of its SVG, its background URLs and
`RENDER_VERSION` (bump it when the compositing changes), so a rebuild only rasterises what
changed and the deploy uploads only what changed — keep the SVG byte-stable, or every OG
image re-renders and re-uploads. Photos are fetched once into `.cache/og/photos/`. A warm
build copies the ~850 cards in about a second. `FITNESS_SHARE_PHOTOS=off`, or the fixtures
source, skips the network (ink cards only); a page with no card falls back to its first
photo, then its section card, and the build carries on.

**The year reel** (design: `docs/superpowers/specs/2026-12-13-year-reel-design.md`) is
the year roundup's share deck as motion: twelve scenes in the riso zine look, rendered with
[Remotion](https://www.remotion.dev/) (React, headless Chrome) at build time.

- `reel/` — the Remotion project: `index.jsx` (the `Reel` composition: the scenes back to
  back, an ink wipe between each, the Story cut's link band), `motion.jsx` (palette, fonts,
  the moves every scene shares, the two cuts' safe areas), `timeline.mjs` (scene lengths
  on a 120 bpm grid, the Story split), `scenes/` (one file per deck card id).
- `tasks/fitness-year-reel.mjs` — Chrome, the bundle (kept in `.cache/reel-bundle/<reel source hash>`, reused until `reel/` changes), `renderReel`: a card per scene (its
  settled frame), the **Reel cut** (`reel.mp4`, one file, no band, Reel-safe margins) and
  the **Story cut** with the link band in parts of 58 s or less (`story-1.mp4`, …;
  Stories cut at 60 s). H.264 yuv420p 30 fps with a silent audio track.
- `tasks/fitness-year-share.mjs` — `yearDeckModel` (what each scene shows) and
  `renderYearDeck`: photos embedded as data URIs (Chrome never fetches), the render cached
  in `.cache/og/roundup/<key>/` by a hash of the deck and every file under `reel/`. A warm
  build copies the files; a changed number or scene re-renders that year (~2 min).
  `deck.json` beside the cache is the exact props it rendered.
- **Chrome** lives in `~/.cache/remotion/` (not `node_modules`, which `npm ci` wipes on
  every deploy); the first build without it downloads it once (~100 MB).
  `REMOTION_CHROME=<path>` points at another. No Chrome, or a render that fails: logged,
  the year page builds without its share deck.
- Preview without a site build: `node scripts/reel-preview.mjs --year 2026 [--scenes
  cover,numbers] [--cut reel|story|both] [--stills] [--out DIR]`, or pass a `deck.json`.

**The people reels** are the same year by who was there: a 25–45 s reel per group James
trained with, and an Instagram carousel (3:4: a top slide, then a slide per group) to tag
them in. Every year from 2026 gets them with no help, in the same build.

- `tasks/fitness-year-people.mjs` — `GROUPS` (what a group is, its inks, its scenes in
  order); `assessGroups` keeps the ones with 12+ sessions and 6+ photos of other people that
  year, and gives any new regular thing (same title, same bar) a reel of its own;
  `renderPeople` writes `people-<id>.mp4`/`.jpg` and `post-<n>.jpg` beside the stats reel,
  each cached by its own deck. Shown by `personal/partials/yr-people.html` (owner only).
- `reel/people/` — the scenes, the slides, `layout.mjs` (photo framing, scene lengths).
- `scripts/photo-faces.py` — where the faces are, for cropping and counting. Detection only
  (YuNet, `scripts/models/`), never recognition. Needs Python with onnxruntime, numpy and
  Pillow: `$FACES_PYTHON`, else `~/jarvis/.venv`. Without it only a curated year has reels.
- **Nobody is named on screen**: James does that in the description or over the reel.
- `tasks/year-people/<year>.json` (optional) curates a year: photos and their order, a
  verbatim quote, a group photo to pan, the handles to tag. Keep children from being the
  subject of a crop. `node scripts/year-people-club.mjs <club checkout> <year>` prints the
  running club's numbers for its `club` field.
- Preview: `node scripts/people-preview.mjs --year 2026 [--only dean,top] [--stills|--posts]
  [--auto] [--out DIR]` (`--auto` ignores the curation).

**The overlay studio** (`/life/studio`; design: `docs/superpowers/specs/2026-12-12-overlay-studio-design.md`)
is where James gets his overlays now. Every activity, race weekend and roundup page has an
owner-only **Download** button (`personal/partials/studio-link.html`, `fitness-share.css`;
`?me` marks a device as his) that opens the studio on that page's session. The studio draws
~115 overlay pieces in the browser — words, big numbers, PB celebrations, stamps, charts,
runs and parkrun, strength, Hyrox, classes, roundups — in 7 font pairs, light or dark text,
with an optional glow or edge-band fade, and downloads the picked ones as transparent
1080-wide PNGs, one file per piece. Nothing is pre-rendered for it:

- `tasks/fitness-studio-data.mjs` writes one small JSON per activity and roundup to
  `/life/studio-data/{a,r}/<id>.json` plus `/life/studio-data/index.json` for the picker
  (~4 MB in all; unchanged files keep their bytes, so a deploy uploads only what changed).
  Facts across activities are computed as they stood that day: the same race last time,
  best-effort ranks among runs, parkrun history and venues, year-to-date, the week strip,
  Hyrox PBs per segment and run pace.
- `personal/assets/scripts/studio/` — `pieces.js` (the piece library: each piece has a gate
  and offers itself only when it renders without a gap), `pieces.css`, `studio.js` (the page),
  copied with the cache hash to `/scripts/studio/` together with html-to-image (the PNG
  export, vendored from npm). The page is `personal/pages/life/studio.html` (`noindex`).
- `/life/studio-render` (`personal/pages/life/studio-render.html`, `noindex`) draws the same pieces
  for other apps: Insta Post Maker's Activities panel loads it in a hidden iframe and asks over
  `postMessage` for a session's pieces and for PNGs (the protocol is in the page's header comment).
  `/life/studio-data/**` is served with `Access-Control-Allow-Origin: *` so the app can read the index.

The pre-rendered Story / Square share cards, their overlays and `/life/share/index.json`
were retired once Insta Post Maker read the studio instead (step 3 of the studio design).

- Re-render the section cards: `node scripts/generate-og-images.mjs`
- Preview the OG images without a full build: `node scripts/generate-og-images.mjs --fitness [outDir]`

---

## Why Skier?

Because life’s too short to debug your own static site generator.
Skier is minimal, type-safe, and doesn’t try to outsmart you.
Want to see how it works? Check out [Skier on GitHub](https://github.com/ripixel/skier).

---

## License

MIT
