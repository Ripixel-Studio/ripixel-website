# Year reel: the year in review, animated

Date: 2026-12-13 · Repo: ripixel-website · Branch: `year-reel`

## Why

James has been watching other apps' year-in-review videos (Hevy's especially) and
wants his own, hyper-personalised one to be as good or better. Our current year
"video" is eight still SVG cards (`scripts/year-story-cards.mjs`) joined by ffmpeg
with a slow zoom and xfade (`tasks/fitness-year-share.mjs`). Nothing moves inside a
card, so it reads as dull next to Hevy's. What he loves in Hevy's is the motion:
"smooth af".

A throwaway Remotion spike (three scenes in our riso zine look with Hevy-style
motion, real 2026 numbers) got "That. Is. GORGEOUS!". The scene list below was
approved as is ("That sounds fantastic"). He also asked that it be Instagram-Reels
friendly, splitting into several videos if need be.

The spike's code is the starting point for the look and motion:
`reel/spike-reference.jsx` on this branch (delete it when the real scenes land). The
spike's video and the Hevy/Strava references are at
`~/work/shots/2026-12-13-year-reel/` (tailnet:
`https://jarvis.tail3065f7.ts.net:8443/2026-12-13-year-reel/`). The Hevy clips are in
`refs/hevy/`, and they stay out of the repo because they show James's face.

## Goals

1. Replace the ffmpeg slideshow with a Remotion-rendered reel: 12 scenes, the riso
   zine look (cream paper `#F5EFDF`, ink `#171311`, yellow `#F2C13C`, magenta
   `#D32E84`, blue `#2148C0`, the sport inks in `tasks/fitness-theme.mjs`
   `TYPE_INKS`; Anton + JetBrains Mono), with Hevy-level motion.
2. Instagram-ready output (see "Instagram" below): one Reel cut, one Story cut.
3. The share cards become the "hold" frame of each scene, rendered from the same
   scene code. One source for cards and video; `scripts/year-story-cards.mjs` and
   the ffmpeg path are retired.
4. Add non-fitness to the year: one "Off the clock" scene in the reel and one new
   chapter on the page, from data already published
   (`life/period/year-YYYY.json`: watching, listening, reading, live).

## Non-goals

- No change to the 2026 publish timing: FitGlue writes the year roundup only after
  the year ends. Everything here is built and previewed locally with
  `FITNESS_PREVIEW_ROUNDUPS=year-2026`.
- No music baked in (Instagram mutes copyrighted audio; he adds a track in-app).
- No whole-life year page: decision #83 (2026-11-18) still stands. Off the clock is
  one chapter of the fitness year, not a new page.
- Not bringing motion to the rest of the website. That is the next project, as a
  shared vanilla-JS motion module (the site is skier + vanilla JS, no React).

## Anti-goals (failure even if it "works")

- Losing the zine look to a generic app style.
- Opening on a blank frame: the opening frame is the Reel thumbnail.
- Key content under Instagram's UI.
- A deploy that breaks or downloads a browser every time because of the reel.

## Approaches considered

1. **Remotion (chosen).** Scenes are React components, rendered frame by frame in
   headless Chrome to MP4 and PNG stills. It has `spring`, `interpolate`, `Sequence`
   and `renderStill`, and the spike proved both the look and the render time (19 s
   for 580 frames on the box). The cost is React, Remotion and a headless Chrome as
   build dependencies of the site. Remotion is free for individuals and companies of
   up to 3 people.
2. **Our own HTML/GSAP page captured frame by frame with Puppeteer, then ffmpeg.**
   Same idea, but we would hand-roll the frame clock, the font and image waits, and
   the stills. More plumbing for the same result.
3. **Animate the existing SVG strings in Node, frame by frame via sharp.** Every ease
   would be hand-rolled, about 1,700 sharp rasterisations per render, and no layout
   engine. Rejected.

## The reel: 12 scenes (approved)

Timing grid: 30 fps. Each scene is a whole number of beats at 120 bpm
(15 frames), so cuts land on a beat whatever track he adds. Scenes get the time
their motion needs, at Hevy's pace (Hevy's scenes are 6–12 s). A guide is about 6 s
for a simple scene and 8–10 s for the day grid, the clock and the PB stars. That puts
a full year at about 75–85 s. The builder tunes the lengths.

| # | Scene | What moves | Data (review model) |
|---|---|---|---|
| 1 | **Cover** | Frame 0 already shows the paper, the "2026" inks and two polaroids, so it is never blank. The rest of the polaroids spring in, the title rises word by word, and the inks slide into register. | cover photos, year, session count |
| 2 | **It all started with…** | The first session of the year appears as a polaroid ("Session #1 · title · date"), then the latest session #N lands on top of it. The caption: "…N sessions later." | first and last session in the year, their photo if any (else a type-ink tile) |
| 3 | **The numbers** | Eight numbers in two rounds. The first four count up big (ease-out, misregistered inks, a pop as each lands, quips typing in). Then they shrink into a 2×4 grid while the other four count in. The hold frame shows all eight, as today's card does. | the same eight numbers and quips as today's numbers card (`NUMBER_ORDER`, `.slice(0, 8)`) |
| 4 | **Every single day** | The grid fills one day at a time in sport inks, race stars pop, the "days moving" counter climbs, and the legend slides in. No dead hold at the end: the scene ends as the legend settles. | `review.days` → `monthBlocks`, legend |
| 5 | **The shape of the year** | The weekly-hours line draws itself left to right, the area fills, and the highs (and the biggest week) pin on as the line passes them. | `review` weeks arc, highs/lows |
| 6 | **Your go-to time** | A clock face. Ticks grow per hour of day by session count, and the busiest arc sweeps in. Then "Mornings · 42% of sessions", the earliest start (ALARM CLOCK award), and the favourite day. | start hours in Europe/London, the awards |
| 7 | **Race day** | Race tickets stack one by one (PBs flagged), then "N PARKRUNS" stamps across them. | `pickTickets`, parkrun summary |
| 8 | **853 PBs** | Many small riso stars gather into the PB total's digits, a shockwave ring hits as it lands, and the biggest leap types in. | the PB total, the biggest leap, up to 3 progressions |
| 9 | **The mix** | Bars race to each sport's session count, then reorder into rank. | the legend counts by sport |
| 10 | **The awards** | Award cards flip in, staggered. | `buildAwards`, first 4 by `AWARD_ORDER` |
| 11 | **Off the clock** | A "back pages" spread: tracks, podcast episodes, books, films and cinema trips count up. Then the live notables type in as a "Saw:" list of titles. There is no gig count: the sidecar's `live` has no totals, and counting notables could undercount. | `life/period/year-YYYY.json` totals (watching, listening, reading) and the `live`/other notables |
| 12 | **Next issue** | "2027" in the three inks, then the booked races slide in, then the link. | `upcoming` (booked races) |

Scenes with no data are dropped, as cards are today: no races, no PBs, no off-the-clock
sidecar. The total then shrinks. Transitions between scenes are the riso ink wipe from
the spike (yellow and magenta slabs), varied in direction.

## Instagram

Two renders of the same scenes:

- **Reel cut** `reel.mp4`: one file however long the year runs (Reels take up to 3 min; a full year is about 80 s). No link band. All text and key content stays inside the
  Reels safe area: about 250 px clear at the top, about 420 px at the bottom (caption
  and buttons), and about 140 px on the right (the icon column). The scene layout
  reads a `safe` prop, so the scenes don't fork. Each scene's key content also sits in
  the centre 1080×1440, because the profile grid crops to 3:4.
- **Story cut** `story.mp4`: the link band at y = 1546, as today, with the Story
  safe area (y 220–1670).
- Both: 1080×1920, 30 fps, H.264 High, yuv420p, faststart, CRF ~18 (Instagram
  re-encodes anyway), plus a **silent AAC stereo track** (some upload paths prefer one).
- **The Story cut splits** (Stories cut uploads at 60 s). It splits at scene
  boundaries into `story-1.mp4`, `story-2.mp4`, …, each ≤ 58 s, packed greedily in
  scene order. Each part is posted as consecutive Stories, which auto-advance, so a
  later part needs no opener of its own. It starts on its first scene's frame 0. Only
  the Reel's opening frame (and part 1's) must be strong. The share block lists the
  parts in order. The Reel cut never splits.

## Cards

Each scene declares a `hold` frame where everything is on screen. Card n is
`renderStill` of scene n at its hold frame in the Story cut (with the band), saved as
`story-NN.png` at 1080×1920, as today. That gives 12 cards (fewer when scenes drop).
The page's OG/roundup cards (`withYearReview`) are untouched.

## Where things live

- `reel/`: the Remotion project (scenes, shared motion helpers such as Rise, Type,
  InkNumber, Wipe and Paper, the composition registry). Plain JSX; it imports nothing
  from the site's build.
- `tasks/fitness-year-share.mjs`: keeps `yearDeckModel` and its helpers (the data),
  extended with the data the new scenes need. `renderYearDeck` keeps its signature and
  returned `YearDeck` shape, extended with `video.reel` (one file) and `video.story` (an array of
  parts). Inside, it bundles `reel/` once per build (`@remotion/bundler`), then calls
  `renderStill` for the cards and `renderMedia` for the cuts. The deck model is the
  composition's `inputProps`. Photos go in as `data:` URIs through the existing
  `photoData` (720 px), so rendering works offline from the cache.
- Caching stays as today: a sha1 over `DECK_VERSION`/`VIDEO_VERSION`, the
  model JSON and the photo hashes, stored beside the outputs in `.cache/og/…`. A
  rebuild with unchanged data renders nothing. Bump both versions.
- The deps are `remotion`, `@remotion/bundler`, `@remotion/renderer`, `react`,
  `react-dom`, pinned exactly (the spike used 4.0.545). They are devDependencies.
- **Chrome lives outside `node_modules`.** `deploy_site.sh` runs `npm ci` in the shared
  checkout, which wipes `node_modules/.remotion`. Point Remotion's `browserExecutable`
  at a persistent path (e.g. `~/.cache/remotion/chrome-headless-shell`, overridable by
  env `REMOTION_CHROME`), and download it there on first use with `ensureBrowser`.
- If rendering fails (no Chrome, a timeout), the build logs a warning and ships the
  page without the share block, the same as today when cards fail. It never fails
  the build.

## The page: chapter "Off the clock"

- A new chapter in `personal/partials/yr-review.html` before "Next issue", which
  becomes chapter 11. "Off the clock" is 10; update the contents list.
- The content is the year's watching, listening, reading and live data from the
  period sidecar: the big totals in the zine's numbers style, plus a short "notables"
  strip (the sidecar's own `notable` items, with their titles). The existing
  `buildRoundupLife` (used by the fallback `rl-year.html`) already shapes this data;
  reuse it.
- Shown only when the sidecar exists for that year. It uses the chapter's existing
  reveal and count-up script; no new motion system.
- Copy: short, in the zine's voice.

## The share block

`yr-share.html` shows the Reel cut as the main video (with the Story cut as a second
option, labelled "with link, for Stories"), then the cards strip as today.
Share and download buttons cover each cut (and each part, if split). Copy names the
use: "for Reels" or "for Stories".

## Testing

- Unit tests (node `--test`, beside the existing `fitness-year-share.test.mjs`) cover
  the model: the new scene data (first and last session, hour-of-day histogram in
  Europe/London, mix, off the clock), scene dropping, the timing (beats, Story parts ≤ 58 s,
  split at scene boundaries, the Reel unsplit), and the cache keys.
- Render tests run only when `REMOTION_CHROME` is available (skipped otherwise):
  render a tiny fixture deck and check the dimensions, durations, the audio track
  present, and that the opening frame isn't blank.
- Manual check: render 2026 locally from the preview data and compare against the
  Hevy reference clips (`~/work/shots/2026-12-13-year-reel/refs/hevy/`) frame by
  frame. The spike's data and assets are regenerated from the build's own review
  model and fonts, not copied. James reviews it on his phone (a private
  artifact page, as with the spike).

## Left to the builder

- Each scene's exact choreography and timings within the beat grid, matching the
  spike's motion vocabulary.
- The structure of the `reel/` project and how scenes receive the `safe` prop.
- Off-the-clock copy and which notables to show.
- Whether the bundle is built per build or cached by hash of `reel/`.
