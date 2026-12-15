// @ts-check
// Run with `npm test`. The year reel (reel/, tasks/fitness-year-reel.mjs): its timeline on
// the beat, the Story cut's split, and — when the box has Chrome — a real render.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FPS, BEAT, STORY_MAX, SCENE_BEATS, timeline, totalFrames, storyParts } from '../reel/timeline.mjs';

const IDS = ['cover', 'start', 'numbers', 'vs', 'days', 'arc', 'clock', 'races', 'hyrox', 'regulars', 'pbs', 'mix', 'awards', 'offclock', 'next'];
const deckOf = (/** @type {string[]} */ ids) => ({ cards: ids.map((id, i) => ({ id, n: i + 1, outOf: ids.length })) });

describe('the reel timeline', () => {
  test('constants: 30 fps, a beat of 15 frames, Story parts up to 58 s', () => {
    assert.equal(FPS, 30);
    assert.equal(BEAT, 15);
    assert.equal(STORY_MAX, 1740);
    assert.deepEqual(Object.keys(SCENE_BEATS), IDS);
  });
  test('a full year: fifteen scenes back to back, 135.5 s, every scene on the beat', () => {
    const tl = timeline(deckOf(IDS));
    assert.deepEqual(tl.map((s) => s.id), IDS);
    assert.equal(totalFrames(tl), 4065);
    // every scene holds at least 2.5 s (5 beats) once its last entrance has landed
    assert.ok(tl.every((s) => s.frames >= 15 * BEAT));
    assert.ok(tl.every((s) => s.frames % BEAT === 0));
    assert.equal(tl[0].from, 0);
    for (let i = 1; i < tl.length; i++) assert.equal(tl[i].from, tl[i - 1].from + tl[i - 1].frames);
  });
  test('each scene holds one beat before it ends', () => {
    for (const s of timeline(deckOf(IDS))) assert.equal(s.hold, s.frames - BEAT);
  });
  test('the Story cut: three parts, each at most 58 s, split only between scenes, every scene once in order', () => {
    const tl = timeline(deckOf(IDS));
    const parts = storyParts(tl);
    assert.equal(parts.length, 3);
    assert.ok(parts.every((p) => p.frames <= STORY_MAX));
    assert.deepEqual(parts.flatMap((p) => p.ids), IDS);
    assert.deepEqual(parts.map((p) => p.part), [1, 2, 3]);
    assert.equal(parts[0].from, 0);
    assert.equal(parts[1].from, parts[0].frames);
    const starts = new Set(tl.map((s) => s.from));
    assert.ok(parts.every((p) => starts.has(p.from)));
  });
  test('a short year: one part', () => {
    assert.equal(storyParts(timeline(deckOf(['cover', 'numbers', 'next']))).length, 1);
  });
  test('a card with no scene length is left out of the timeline', () => {
    assert.deepEqual(timeline(deckOf(['cover', 'mystery', 'next'])).map((s) => s.id), ['cover', 'next']);
  });
});

// ---------------------------------------------------------------------------
// Rendering (tasks/fitness-year-reel.mjs)

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findChrome, CHROME_REL } from './fitness-year-reel.mjs';
import { buildYearReview } from './fitness-year-review.mjs';
import { storyContext } from './fitness-roundup-story.mjs';
import { yearDeckModel } from './fitness-year-share.mjs';

describe('finding Chrome', () => {
  test('REMOTION_CHROME that does not exist, and nothing at home: none', async () => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), 'reel-home-'));
    assert.equal(findChrome({ REMOTION_CHROME: '/nope/chrome' }, home), '');
  });
  test('the copy under ~/.cache/remotion is found', async () => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), 'reel-home-'));
    const p = path.join(home, CHROME_REL);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, '');
    assert.equal(findChrome({}, home), p);
  });
  test('REMOTION_CHROME wins when it exists', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'reel-chrome-'));
    const p = path.join(dir, 'chrome');
    await fs.writeFile(p, '');
    assert.equal(findChrome({ REMOTION_CHROME: p }, '/nowhere'), p);
  });
});

/** A small year with photos off: enough for the cover, the numbers and the days. */
function fixtureDeck() {
  const e = (/** @type {string} */ slug, /** @type {string} */ t, /** @type {any} */ x = {}) => ({ slug, showcaseId: slug, title: slug, activityType: 'ACTIVITY_TYPE_RUN', tag: 'run', startTime: t, durationSeconds: 3600, distanceMeters: 5000, photoUrls: [], ...x });
  const entries = [e('a', '2026-01-03T09:00:00Z'), e('b', '2026-02-04T07:00:00Z', { tag: 'strength', activityType: 'ACTIVITY_TYPE_WEIGHT_TRAINING', distanceMeters: 0, totalWeightKg: 4000 }), e('c', '2026-05-08T18:00:00Z')];
  const files = entries.map((x) => ({ slug: x.slug, entry: x, activity: { title: x.title, startTime: x.startTime } }));
  const year = { key: 'year-2026', roundup: { periodType: 'ROUNDUP_PERIOD_TYPE_YEAR', periodStart: '2026-01-01T00:00:00Z', periodEnd: '2027-01-01T00:00:00Z' } };
  const deck = yearDeckModel(buildYearReview(year, storyContext({ files, entries, roundupFiles: [year] })));
  const keep = deck.cards.filter((c) => ['cover', 'numbers', 'days'].includes(c.id));
  return { ...deck, cards: keep.map((c, i) => ({ ...c, n: i + 1, outOf: keep.length })) };
}

/** @param {string} file */
const probe = (file) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,r_frame_rate:format=duration', '-of', 'json', file], { encoding: 'utf8' }));
const canRender = (() => { try { execFileSync('ffprobe', ['-version'], { stdio: 'ignore' }); return Boolean(findChrome()); } catch { return false; } })();

describe('rendering the reel', () => {
  test('a three-scene year: the Reel, one Story part, a card per scene, frame 0 not blank', { skip: !canRender && 'no Chrome or ffprobe on this machine', timeout: 600_000 }, async () => {
    const { renderReel, bundleReel } = await import('./fitness-year-reel.mjs');
    const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'reel-out-'));
    const deck = fixtureDeck();
    const r = await renderReel({ deck, outDir, chrome: findChrome(), serveUrl: await bundleReel() });
    const total = totalFrames(timeline(deck));
    const p = probe(r.reel.path);
    const v = p.streams.find((/** @type {any} */ s) => s.codec_type === 'video');
    assert.equal(v.width, 1080);
    assert.equal(v.height, 1920);
    assert.equal(v.r_frame_rate, '30/1');
    assert.equal(p.streams.filter((/** @type {any} */ s) => s.codec_type === 'audio').length, 1);
    assert.ok(Math.abs(Number(p.format.duration) - total / 30) < 0.1, `duration ${p.format.duration} vs ${total / 30}`);
    assert.equal(r.story.length, 1);
    assert.deepEqual(r.cards.map((c) => c.id), ['cover', 'numbers', 'days']);
    assert.match(path.basename(r.cards[0].path), /^story-01\.png$/);
    const { getSharp } = await import('../scripts/generate-og-images.mjs');
    const sharp = await getSharp();
    const meta = await sharp(r.cards[0].path).metadata();
    assert.equal(meta.width, 1080);
    assert.equal(meta.height, 1920);
    const first = path.join(outDir, 'frame0.png');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', r.reel.path, '-frames:v', '1', first]);
    const stats = await sharp(first).stats();
    assert.ok(stats.channels.some((c) => c.stdev > 10), 'frame 0 has something on it');
  });
});

// ---- final review fixes ----------------------------------------------------------------
import { dayStart, FILL, labelRows, coverLayout } from '../reel/layout.mjs';

describe('the reel layout helpers', () => {
  test('days: every square, the last of a leap year included, starts by the end of the fill and so settles', () => {
    for (const n of [365, 366]) {
      assert.ok(dayStart(n - 1, n) <= FILL[1], `day ${n} of ${n} starts by ${FILL[1]}`);
      assert.equal(dayStart(0, n), FILL[0]);
      for (let i = 1; i < n; i++) assert.ok(dayStart(i, n) >= dayStart(i - 1, n), 'in order');
    }
  });
  test('arc labels: highs closer than a label width go to another row; no two labels in a row overlap; past two rows, no label', () => {
    const W = 870, LW = 260;
    const rows = labelRows([470, 520, 860], W, LW);
    assert.notEqual(rows[0], rows[1]);
    const placed = [470, 520, 860].map((x, i) => ({ x: Math.min(x, W - LW), r: rows[i] })).filter((p) => p.r >= 0);
    for (const a of placed) for (const b of placed) if (a !== b && a.r === b.r) assert.ok(Math.abs(a.x - b.x) >= LW, `row ${a.r}: ${a.x} vs ${b.x}`);
    assert.deepEqual(labelRows([0, 10, 20], W, LW), [0, 1, -1]);
    assert.deepEqual(labelRows([0, 300, 600], W, LW), [0, 0, 0]);
  });
  test('cover with no photos: the sticker inside the safe area and clear of the kicker, the title settled on frame 0', () => {
    const reel = { top: 250, bottom: 1500, left: 70, right: 140, band: false };
    const story = { top: 300, bottom: 1530, left: 70, right: 70, band: true };
    for (const safe of [reel, story]) {
      const l = coverLayout(safe, false);
      assert.ok(l.stickerTop >= safe.top, `sticker at ${l.stickerTop}, safe from ${safe.top}`);
      assert.ok(l.titleTop + 640 <= safe.bottom, 'the block fits');
      assert.ok(l.titleTop - safe.top > 150, 'centred, not hugging the top');
      assert.equal(l.settled, true);
      const p = coverLayout(safe, true);
      assert.equal(p.settled, false);
      assert.ok(p.stickerTop >= safe.top);
    }
  });
});

describe('bundling', () => {
  test('bundleReel bundles into .cache/reel-bundle and leaves nothing in the system temp dir', { timeout: 300_000 }, async () => {
    const leftovers = async () => (await fs.readdir(os.tmpdir())).filter((n) => /^(remotion-webpack-bundle-|reel-public-)/.test(n)).length;
    const before = await leftovers();
    const url = execFileSync(process.execPath, ['-e', "import('./tasks/fitness-year-reel.mjs').then(async (m) => console.log(await m.bundleReel()))"], { encoding: 'utf8' }).trim().split('\n').at(-1);
    assert.equal(await leftovers(), before);
    assert.match(String(url), /\.cache\/reel-bundle\//);
  });
});
