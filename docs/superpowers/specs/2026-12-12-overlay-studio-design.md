# Overlay studio — design

2026-12-12 · James + Jarvis · status: approved to build (James, 2026-12-12 evening: "keep working and deploy this")

## Why

James posts his sessions to Instagram by laying the site's transparent overlay pieces
(title, splits, PBs, numbers) over his own photos. He downloads them (never "Share":
downloaded files last, and Instagram lets him place several at once). Three things are wrong
today:

- The full **share cards** (Story / Square, photo or colour backgrounds) are never used, yet
  they are most of what the build renders and uploads (283 MB, 2,747 files under
  `/life/share`; `.cache/og` 613 MB on the box; mass re-renders hit Firebase upload 429s).
- Every overlay is in **one font** (Anton + JetBrains Mono) and will look the same post after
  post.
- Pieces have no **backing fade**, so on bright or busy photos he has to open another app to
  add a gradient.

He also wants far more variety: atomic pieces (just the title), new charts, sub-versions
(Hyrox runs only, stations only, effective pace per run) and loud PB celebrations (medals,
finisher patches…). The full catalogue was explored in a prototype (below) and he loved it.

Cost today is £0 (Firebase Spark, ~0.3–0.6 GB of the free 10 GB); the problem is churn and
upload volume, not money.

## Goals

- A standalone **studio page** where James picks an activity, browses every overlay piece
  that activity's data supports, styles them, and downloads them as transparent PNGs —
  several at once, one file per piece.
- **Style**: 7 font pairs, light / dark text, fade none / glow / edge band with a strength
  slider. One style applies to the whole download batch (his call).
- **~115 pieces** in 10 families (the prototype's set, minus the three he cut: Medal tiers,
  Starburst sticker, Comic POW).
- Works on his **PC and his phone**.
- **Nothing pre-rendered** for sharing any more; the build ships data, the browser draws.
- Retire the share cards and pre-rendered overlays, and everything that only existed for them.

## Non-goals

- Composing pieces onto his photo and exporting the finished post. The photo is only a
  preview backdrop; he composes in Instagram.
- Per-piece styles (one style per batch was his choice).
- Any public/visitor feature. The studio is his tool.
- Fixing upstream data problems found on the way (see "Data quality") — separate tasks.

## Anti-goals

- Text escaping a piece's bounds, in any font. (He flagged this on the badge pieces; the
  prototype fixed it with a fit-to-width pass. It is an acceptance criterion.)
- A share/download flow that's slower than today's: open activity → Download → pick → files
  on the device.
- Breaking link previews: the landscape **OG image** on every page stays exactly as it is.

## Approaches (decided)

1. **Pre-render every combination** (today's model, extended). 115 pieces × 7 fonts × 2 tones
   × 3 fades per activity: storage and upload grow combinatorially; any style tweak re-renders
   everything. Rejected.
2. **Draw in the browser from shipped data** — **chosen** (James, "Option B"). The build
   publishes a small JSON per activity; a client-side piece library draws HTML/SVG and exports
   PNGs. New pieces and styles cost nothing to store; the only per-activity output is a few KB.
3. Hybrid (pre-render a default set, client for the rest). Keeps both pipelines alive for no
   benefit he asked for. Rejected.

## How it works

### Entry point

- The activity / event / roundup page's share control becomes a single **Download** link to
  `/life/studio?a=<a|r>:<slug or key>`, shown only on James's devices (existing `?me` mechanism:
  `head.html` sets `html[data-me]` from `localStorage['ripixel-me']`; CSS hides the link for
  everyone else). It is a normal link in the same tab.
- The studio opens with that activity selected. With no `?a`, it opens on the newest activity.
- The studio page itself: `noindex`, linked from nowhere public. It is not secret (all its
  data is already public on the activity pages); for a visitor without `data-me` it shows a
  one-line "nothing here" instead of the tool.

### Data the build ships

- A new build task writes **`/life/studio-data/{a,r}/<id>.json`** per activity and roundup
  (a race weekend's button opens its first race), plus **`/life/studio-data/index.json`** for the picker (id, kind,
  title, date, photo thumbnail URL, flags: race, pb, has-hyrox, has-sets…).
- Content = what the prototype's `data.js` / `extra.js` carry, built from the existing view
  models (`activityShareModel` / event / roundup models in `tasks/fitness-share-models.mjs`,
  the activity view in `tasks/fitness-activity-views.mjs`) plus:
  - Hyrox: official splits, `effectivePaces(race, date)` (`tasks/fitness-hyrox.mjs:110`),
    the previous non-simulation races with their run paces, division, ranks, Roxzone.
  - Runs: km splits, best efforts with rank among runs only (pace > 200 s/km filter), the same
    race last year (splits + time) when it exists.
  - Parkrun: run number, history (times), venues visited, age grade, position.
  - Strength: sets grouped by exercise (kg, reps, duration, distance), volume, PBs with
    previous best, year-to-date tonnage.
  - Series downsampled to ~90 points (HR, pace, altitude, cadence, power), route ~160 points,
    HR zones, weather, effort, calories, start time, the photo URL(s).
  - Context: week strip, training balance, year-so-far totals.
- Size: ~3–6 KB each × ~750 ≈ 3–4 MB total. Firebase already uploads only changed files, so a
  nightly deploy uploads just the new/changed JSONs.
- A field is omitted when the data is missing or known-bad; pieces check for it (below).

### The piece library

- Plain browser JS, no bundler (the site has none): `personal/assets/scripts/studio/pieces.js`
  + `pieces.css`, copied with the cache hash to `/scripts/studio/` like `route-map.js`.
  Studio page script alongside it.
- Each piece: `{ id, family, name, needs(d) → bool, html(d, style) → string, tall? }`.
  Availability is decided by **`needs(d)` against the activity's data**, not by activity type,
  so a run with power gets the power chart and one without doesn't.
- Families: Words, Big numbers, PB celebrations, Stamps & context, Charts, Runs & parkrun,
  Strength, Hyrox, Classes, Roundups — the prototype's list, as rendered at the catalogue.
- Styles are CSS variables on the stage (`--df/--dw/--ds` display font, `--lf/--lw` label font,
  ink/dim/accent colours per tone, fade colour/alpha). Fades are `::before` gradients: glow
  (radial, closest-side) and edge band (linear to the frame edge). Fade colour is automatic:
  black under light text, white under dark text.
- **Text fitting**: SVG labels carry a max width (`data-fitw`) and HTML lines that must stay
  in a box carry `.fitw`; a `fitText()` pass after every render and before every export shrinks
  them (font size down to 72 %, then `textLength` squeeze). Fonts differ a lot in width
  (Heavy vs Zine), so this runs per font.
- Fonts: the 7 Google Fonts pairs (Anton/JetBrains Mono, Barlow Condensed/Barlow Semi
  Condensed, Big Shoulders Display/IBM Plex Mono, Fraunces/DM Mono, Archivo Black/Archivo,
  Permanent Marker/Space Mono, Inter) loaded on the studio page only; render waits on
  `document.fonts.ready`.

### The studio page

Desktop (≥ 900 px), three columns and a tray:

```
┌ Life · Studio  [▣ Hyrox London ExCeL · Thu 3 Dec ▾]           [🎲 Surprise me] ┐
│ Font  (7 chips) │      ┌──────────────┐      │ All·Words·Numbers·PB·Hyrox… │
│ Tone  light/dark│      │   preview    │      │ ▢ ▢ ▢ ▢ ▢   (thumbnails,   │
│ Fade  none/glow/│      │  9:16 over   │      │ ▢ ▢ ▢ ▢ ▢    + to pick)    │
│       band ───○ │      │  the photo   │      │ ▢ ▢ ▢ ▢ ▢                  │
│ Preview on:     │      └──────────────┘      │                             │
│ photo/mine/none │   ‹  Title alone  [+Add] › │                             │
├─────────────────┴────────────────────────────┴─────────────────────────────┤
│ [▫][▫][▫]  3 picked                                    [Download 3 PNGs]  │
└────────────────────────────────────────────────────────────────────────────┘
```

Phone: preview on top (sticky), family tabs scroll sideways, 3-across thumbnail grid, Style
opens as a bottom sheet, the tray + Download bar is fixed at the bottom.

- **Activity picker**: a sheet listing activities, events and roundups newest first, with
  search and filters (Races, PBs, This week, Roundups).
- **Preview**: the focused piece at 1080×1920 over the activity's photo, his own photo (local
  file input; never uploaded) or a checkerboard. ‹ › and arrow keys step through pieces; space
  or **+ Add** toggles it into the tray.
- **Surprise me**: random font, tone, fade, strength, and one random piece shown in the
  preview. It **never** changes the download picks (his explicit call).
- **Download**: for each picked piece, draw it alone off-screen at 1080 px wide with padding
  for the fade, run `fitText`, export a transparent PNG (fade baked in) with html-to-image,
  and save it as `<date>-<slug>-<piece>-<font>-<tone>.png`. Sequential downloads ~350 ms
  apart. html-to-image is vendored into the repo (like Leaflet), not loaded from a CDN.
  The prototype proved the export (1080×820 transparent PNG from headless Chromium).

### What gets retired

- **Share cards**: Story / Square / photo-variant / ink renders, the share picker
  (`personal/partials/share-button.html`) and its CSS, `/life/share/<kind>/<id>/…` outputs,
  `/life/share/index.json`, the `firebase.json` CORS rule for `/life/share/**`.
- **Pre-rendered overlays**: `scripts/share-overlays.mjs`, the overlay outputs, and their tests
  (`tasks/fitness-share-overlays.test.mjs`).
- **Keep the OG landscape image.** It is drawn by `scripts/share-cards.mjs` with models from
  `tasks/fitness-share-models.mjs`, so those are first **split**: the landscape drawing moves
  to its own module (e.g. `scripts/fitness-og-cards.mjs`) and the rest is deleted. The landscape SVG
  must come out byte-identical so the `.cache/og` hashes hold and nothing re-renders or
  re-uploads. Output path for the landscape stays wherever pages' `og:image` points today.
- **Jarvis**: delete the `sharecards` domain (`gateway/domains/sharecards.py`, its test, its
  `inventory_meta.py` entries, `docs/domains.md` / `docs/notices.md` lines) and
  `site_rebuild.sh`'s manifest copy. Decision 84 (2026-11-20) already ordered this and it was
  never done: it pushed `share_race` on 3 Dec and `share_pb` on 10 Dec.
- Docs: README sharing sections, `skier.personal.tasks.mjs` comment,
  `~/jarvis-memory/products/ripixel-website.md` share lines, in the change that makes them true.
- `.cache/og` prune: delete cached share-card / overlay renders once nothing references them.

### Data quality (found while prototyping; not in this work)

Pieces whose data is wrong stay hidden (`needs()` returns false) until fixed upstream:

- Streak data: `longestDays` is always 120 and the calendar is empty (FitGlue).
- The duplicate ExCeL twin activity makes a race compare against itself.
- Best-effort history includes non-run efforts (the studio filters to runs itself).
- November's `effort*Count` fields are 0 (the studio derives from `dayEntries.effortLevel`).

## Acceptance

- From any activity page on his device, Download opens the studio on that activity; picking 3
  pieces and Download saves 3 transparent 1080-wide PNGs on desktop Firefox/Chrome and on his
  Android phone.
- Every piece renders for every sample kind it claims (run, parkrun, strength, Hyrox, yoga,
  spin, roundup), in all 7 fonts × 2 tones, with **no text outside the piece's bounds** — an
  automated headless check over the shipped data fixtures.
- A visitor sees no Download link and no studio.
- After the retirement deploy: `/life/share` holds only the landscape OG images, every page's
  `og:image` still resolves, and the nightly deploy uploads only changed files.
- Jarvis no longer has a `sharecards` domain; its tests pass.

## Rollout

Calls made while James was out (12 Dec evening), to revisit with him:

- Step 3 waited for his answer on **Insta Post Maker's Activities panel**, which read the
  pre-rendered overlays from `/life/share/index.json` (`insta-post-maker/src/activities.ts`):
  retire the panel, link it to the studio, or have it reuse the piece library. His answer
  (2026-12-13): "Insta Post Maker should read the new studio data" — shipped as
  insta-post-maker#19 + ripixel-website#604/#605 (`/life/studio-data` + `/life/studio-render`).
- The **year story deck + MP4** (`tasks/fitness-year-share.mjs`) stays for now; it is a
  separate feature (year in review) and he hasn't said he doesn't use it.
- The Jarvis `sharecards` domain is removed now (decision 84 already ordered it).

1. Data task + studio page + piece library, behind `?me`; the old share button untouched.
   Deploy, James tries it.
2. Switch the activity/event/roundup button to the studio link.
3. Retire cards, overlays, index.json; split out OG; remove the Jarvis domain. **Done**
   (2026-12-13): the landscape OG card moved to `scripts/fitness-og-cards.mjs` +
   `tasks/fitness-og-models.mjs`, byte-identical (every `.cache/og` hash held, nothing
   re-rendered); `/life/share` now holds only the OG images and the year deck.

## Left to the builder

- Exact JSON field names and how the data task reuses the view models.
- Module layout inside `personal/assets/scripts/studio/`.
- How the headless no-overflow check is run (Chromium headless shell is on the box).
- Picker search and filter details.

## Reference

Prototype (kept): `~/work/tmp/keep/overlay-studio-prototype/` — `index.html` (catalogue),
`studio.html`, `pieces.js`, `pieces.css`, `data.js` / `extra.js` (sample data built from
`.cache/fitness`), `fades-mockup.html`. Rendered over the tailnet while it lasts:
https://jarvis.tail3065f7.ts.net:8443/2026-12-12-overlay-catalogue/studio.html
