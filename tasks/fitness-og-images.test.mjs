// @ts-check
// Run with `npm test`. The render tests go through sharp for real (a card ≈ 50–150 ms).
// OG cards: models (fitness-og-models), drawing (scripts/og-cards), backgrounds,
// rendering and cache (fitness-og-images).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { renderOgImages, fitnessOgImagesTask, ogJobs, backgroundsFor, RENDER_VERSION } from './fitness-og-images.mjs';
import { activityOgModel, roundupOgModel, parkrunHistory, parseClock, splitsOf, topSets, sessionPrs, roundupCalendar } from './fitness-og-models.mjs';
import { buildOgSVG, fitDisplay, clipMono, monoW, antonW, OG, lighten, shortSegment, watermark, cardTheme } from '../scripts/fitness-og-cards.mjs';
import { buildSectionSVG, woffToSfnt, ensureFonts, getSharp, PAGES } from '../scripts/generate-og-images.mjs';
import { TYPE_INKS } from './fitness-theme.mjs';
import { loadFitnessData } from './fitness-fetch.mjs';
import { resolveNeighbours } from './fitness-roundup-views.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(REPO, 'fixtures', 'fitness');
const require = createRequire(import.meta.url);

async function fixtures() {
  return loadFitnessData({ env: {}, source: 'fixtures', fixturesDir: FIXTURES });
}
/** @param {any[]} acts @param {string} slug */
const find = (acts, slug) => acts.find((a) => a.slug === slug);
/** @param {any[]} roundups */
const roundupCtx = (roundups) => ({ byKey: new Map(roundups.map((f) => [f.key, f])), neighbours: resolveNeighbours(roundups), activitySlugs: new Set(), showPhotoGallery: true });

/** A fake photo host: every URL is the same small JPEG; `fail` URLs 404. */
async function photoHost(fail = /never/) {
  const sharp = await getSharp();
  const jpeg = await sharp({ create: { width: 300, height: 400, channels: 3, background: '#3a6' } }).jpeg().toBuffer();
  /** @type {string[]} */
  const hits = [];
  const fetchImpl = /** @type {typeof fetch} */ (/** @type {unknown} */ (async (/** @type {string} */ url) => {
    hits.push(String(url));
    if (fail.test(String(url))) return new Response('nope', { status: 404 });
    return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
  }));
  return { fetchImpl, hits };
}

describe('theme', () => {
  test('TYPE_INKS match fitness-types.css (--type, --type-on, --type-text)', async () => {
    const css = await fs.readFile(path.join(REPO, 'personal/assets/styles/main/fitness-types.css'), 'utf8');
    for (const [key, ink] of Object.entries(TYPE_INKS)) {
      const m = new RegExp(`\\.fit-type--${key}\\s*\\{([^}]*)\\}`).exec(css);
      assert.ok(m, `.fit-type--${key} in the CSS`);
      const v = (/** @type {string} */ name) => new RegExp(`--${name}:\\s*([^;]+);`).exec(m[1])?.[1].trim().toUpperCase();
      assert.equal(v('type'), ink.type, `${key} --type`);
      assert.equal(v('type-text'), ink.text, `${key} --type-text`);
      const on = v('type-on') === 'VAR(--INK)' ? '#171311' : v('type-on') === '#FFF' ? '#FFFFFF' : v('type-on');
      assert.equal(on, ink.on, `${key} --type-on`);
    }
  });
  test('lighten mixes toward white; the photo theme lightens the ink for text, the ink theme uses --type-on', () => {
    assert.equal(lighten('#000000', 0.5), '#808080');
    assert.equal(cardTheme('photo', TYPE_INKS.pilates).accent, lighten('#7C3AED', 0.3));
    assert.equal(cardTheme('ink', TYPE_INKS.hybrid).fg, '#171311');
    assert.equal(cardTheme('ink', TYPE_INKS.run).fg, '#F5EFDF', 'white --type-on reads as paper');
  });
});

describe('models', () => {
  test('parkrun: the numbers, the PB badge; splits and route carried', async () => {
    const { activities, index } = await fixtures();
    const m = activityOgModel(find(activities, 'colwick-parkrun-2026-10-17'), index, { parkruns: parkrunHistory(activities) });
    assert.equal(m?.template, 'parkrun');
    assert.equal(m?.pill, 'PARKRUN');
    assert.equal(m?.kicker, 'parkrun · Colwick parkrun');
    assert.deepEqual(m?.stats.map((s) => s.label), ['distance', 'time', 'avg pace', 'avg hr']);
    assert.equal(m?.badge.kind, 'pb');
    assert.ok(Array.isArray(m?.splits));
    assert.ok(m?.route.length > 10);
    assert.deepEqual(m?.photos, ['https://storage.googleapis.com/fitglue-server-prod-showcase-assets/activity_photos/kQ2v9bX1ZtNcR4mL8pW6yHdE3aF7/act_01JA9W3K2QX7/finish-funnel_p.jpg']);
  });
  test('parkrun: not a PB → the gap to the best earlier parkrun', async () => {
    const { activities, index } = await fixtures();
    const f = structuredClone(find(activities, 'colwick-parkrun-2026-10-17'));
    f.activity.enrichments.parkrun.isTimePb = false;
    f.activity.enrichments.personalRecords = { records: [] };
    const history = [{ slug: 'older', date: Date.parse('2026-09-01T09:00:00Z'), seconds: 19 * 60 + 30 }, ...parkrunHistory([f])];
    const m = activityOgModel(f, index, { parkruns: history });
    assert.deepEqual(m?.badge, { kind: 'gap', tone: 'loss', text: '+0:22 vs PB 19:30' });
  });
  test('strength (Hevy): top sets heaviest first by volume; the badge names the heaviest-lift PB first', async () => {
    const { activities, index } = await fixtures();
    const m = activityOgModel(find(activities, 'push-day-2026-10-13'), index);
    assert.equal(m?.template, 'strength');
    assert.ok(m?.topSets.length >= 2);
    assert.match(m?.topSets[0].value, /kg × \d+|reps|:/);
    assert.equal(m?.topSets.find((/** @type {any} */ s) => /bench/i.test(s.name))?.tag, 'PB');
    assert.deepEqual(m?.badge, { kind: 'pb', text: '2 personal records' });
  });
  test('a ride is "other": four numbers, the route', async () => {
    const { activities, index } = await fixtures();
    const m = activityOgModel(find(activities, 'evening-ride-to-the-reservoir-2026-10-15'), index);
    assert.equal(m?.template, 'other');
    assert.equal(m?.stats.length, 4);
    assert.ok(m?.route.length > 10);
    assert.equal(m?.badge.kind, '');
  });
  test('roundup: totals, a week of calendar cells', async () => {
    const { roundups } = await fixtures();
    const m = roundupOgModel(roundups[0], roundupCtx(roundups));
    assert.equal(m.template, 'roundup');
    assert.equal(m.title, 'WEEK 42');
    assert.equal(m.pill, 'WEEKLY ROUNDUP');
    assert.equal(m.calendar.type, 'week');
    assert.equal(m.calendar.days.length, 7);
    assert.ok(m.totals.length >= 2);
  });
  test('helpers: parseClock, splitsOf drops a short last km, topSets formats, sessionPrs order, calendar columns', () => {
    assert.equal(parseClock('24:39'), 1479);
    assert.equal(parseClock('1:02:03'), 3723);
    assert.equal(parseClock('nope'), 0);
    const splits = splitsOf([{ km: 1, durationSeconds: 300 }, { km: 2, durationSeconds: 310 }, { km: 3, durationSeconds: 60 }]);
    assert.deepEqual(splits.map((s) => s.pace), ['5:00', '5:10']);
    assert.deepEqual(splitsOf([{ km: 1, durationSeconds: 300 }]), []);
    assert.deepEqual(topSets([
      { exerciseName: 'Row', reps: 0, weightKg: 0, distanceMeters: 500 },
      { exerciseName: 'Squat', reps: 5, weightKg: 100 }, { exerciseName: 'Squat', reps: 8, weightKg: 80 },
      { exerciseName: 'Plank', durationSeconds: 60 },
    ], new Set(['squat'])), [
      { name: 'Squat', value: '100 kg × 5', tag: 'PB' },
      { name: 'Row', value: '500 m', tag: '' },
      { name: 'Plank', value: '1:00', tag: '' },
    ]);
    assert.deepEqual(sessionPrs([{ recordType: 'fastest_5k' }, { recordType: 'deadlift_heaviest_weight' }]).map((p) => p.metric), ['HEAVIEST LIFT', 'FASTEST']);
    const cal = roundupCalendar('month', { periodStart: '2026-10-01T00:00:00Z', periodEnd: '2026-11-01T00:00:00Z', dayEntries: [{ date: '2026-10-05', effortLevel: 3 }] });
    assert.equal(cal.days.length, 31);
    assert.equal(cal.days[0].dow, 3, '1 Oct 2026 is a Thursday');
    assert.equal(cal.days.find((d) => d.level === 3)?.col, 1);
  });
});

describe('backgrounds', () => {
  test('collage first for a weekend, up to three photos for races, else the first photo; the ink card last', () => {
    const ids = (/** @type {any[]} */ v) => v.map((x) => x.id);
    assert.deepEqual(ids(backgroundsFor({ kind: 'event', collage: ['a', 'b'], photos: ['a', 'b', 'c'] })), ['collage', 'photo-1', 'photo-2', 'photo-3', 'ink']);
    assert.deepEqual(ids(backgroundsFor({ kind: 'activity', template: 'race', photos: ['a', 'b'] })), ['photo-1', 'photo-2', 'ink']);
    assert.deepEqual(ids(backgroundsFor({ kind: 'activity', template: 'run', photos: ['a', 'b'] })), ['photo-1', 'ink']);
    assert.deepEqual(ids(backgroundsFor({ kind: 'activity', template: 'run', photos: [] })), ['ink']);
    assert.deepEqual(backgroundsFor({ kind: 'activity', template: 'run', photos: ['a'] })[0], { id: 'photo-1', mode: 'photo', bg: ['a'] });
  });
  test('ogJobs: one job per activity and roundup', async () => {
    const data = await fixtures();
    assert.deepEqual(ogJobs(data).map((j) => `${j.model.kind}:${j.model.id}`).sort(), [
      'activity:colwick-parkrun-2026-10-17',
      'activity:evening-ride-to-the-reservoir-2026-10-15',
      'activity:push-day-2026-10-13',
      'roundup:month-09-2026',
      'roundup:week-42-2026',
    ]);
  });
});

describe('drawing', () => {
  test('fitDisplay: one line when it fits, two when it must, an ellipsis past that', () => {
    assert.deepEqual(fitDisplay('Push day', 900, { max: 140, min: 60 }), { size: 140, lines: ['PUSH DAY'] });
    const two = fitDisplay('Evening ride to the reservoir and back again', 900, { max: 140, min: 60, max2: 104 });
    assert.equal(two.lines.length, 2);
    assert.ok(two.lines.every((l) => antonW(l, two.size) <= 900));
    const cut = fitDisplay('word '.repeat(60), 500, { max: 100, min: 60 });
    assert.equal(cut.lines.length, 2);
    assert.match(cut.lines[1], /…$/);
    assert.equal(fitDisplay('one two three four five six seven', 400, { max: 100, min: 60, lines: 1 }).lines.length, 1);
  });
  test('clipMono cuts to width with an ellipsis', () => {
    assert.equal(clipMono('short', 1000, 20), 'short');
    const c = clipMono('a much longer label than fits', 200, 20);
    assert.match(c, /…$/);
    assert.ok(monoW(c, 20) <= 200);
  });
  test('shortSegment names the columns', () => {
    assert.equal(shortSegment({ key: 'run_3', label: 'Run 3' }), 'R3');
    assert.equal(shortSegment({ key: 'wall_balls', label: 'Wall Balls' }), 'WALL');
    assert.equal(shortSegment({ key: 'mystery_station', label: 'Mystery' }), 'MYSTE');
  });
  test('every template draws in both looks, escaped, at 1200×630', async () => {
    const data = await fixtures();
    const jobs = ogJobs(data);
    const race = { template: 'race', kind: 'activity', id: 'r', ink: TYPE_INKS.hybrid, pill: 'HYROX', kicker: 'HYROX · <Open>', title: 'Hyrox & Friends', dateLine: 'WED', total: '1:29:42', badge: { kind: 'pb', text: 'New PB · was 1:30:00' }, ranks: [{ value: '#1', label: 'overall' }], runs: '43:10', stations: '39:16', roxzone: '7:24', avgHr: 168, rows: Array.from({ length: 16 }, (_, i) => ({ key: i % 2 ? 'skierg' : `run_${i / 2 + 1}`, label: i % 2 ? 'SkiErg' : `Run ${i / 2 + 1}`, isRun: !(i % 2), seconds: 300 + i, duration: '5:00', avgHr: 160 + i, delta: i ? '+0:01' : '', deltaTone: 'loss', isPB: i === 3 })) };
    const event = { template: 'event', kind: 'event', id: 'e', ink: TYPE_INKS.hybrid, pill: 'RACE WEEKEND', kicker: 'RACE WEEKEND', title: 'Hyrox Birmingham', raceCount: 2, totalTime: '2:45:11', pbCount: 0, divisionCount: 2, races: [{ date: '27 Oct', division: 'Doubles', total: '1:15:29', badge: { kind: 'gap', tone: 'loss', text: '+2:55 vs PB 1:12:34' }, ranks: [], partner: 'Stephen', avgHr: '167' }, { date: '28 Oct', division: 'Solo', total: '1:29:42', badge: { kind: '', text: '' }, ranks: [{ value: '#270', label: 'overall' }], partner: '', avgHr: '' }] };
    const models = [...jobs.map((j) => j.model), race, event];
    for (const m of models) {
      for (const mode of /** @type {const} */ (['photo', 'ink'])) {
        const svg = buildOgSVG(m, mode);
        assert.match(svg, new RegExp(`^<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${OG.w} ${OG.h}"`), `${m.template} ${mode}`);
        assert.doesNotMatch(svg, /NaN|undefined/, `${m.template} ${mode} has no NaN/undefined`);
        assert.match(svg, /james\.ripixel\.co\.uk\/life/);
      }
    }
    const svg = buildOgSVG(race, 'photo');
    assert.match(svg, />HYROX · &lt;OPEN&gt;</);
    assert.match(svg, />HYROX &amp; FRIENDS</);
    assert.match(svg, />SKI<|>R1</);
    assert.match(svg, /id="scrim"/, 'photo cards carry the scrim');
    assert.doesNotMatch(buildOgSVG(race, 'ink'), /id="scrim"/);
    assert.match(buildOgSVG(event, 'ink'), /fill-opacity="0.13"/, 'the ink look fills its free space with the poster word');
  });
  test('watermark: nothing in a sliver, the word fitted to the box', () => {
    const th = cardTheme('ink', TYPE_INKS.run);
    assert.equal(watermark(th, 'HYROX', 0, 0, 900, 60), '');
    assert.match(watermark(th, '2 races', 0, 0, 900, 600), />2 RACES<|>2<\/text>/);
  });
  test('buildSectionSVG keeps the committed cards\' treatment', () => {
    const svg = buildSectionSVG(PAGES.find((p) => p.id === 'fitness'));
    assert.match(svg, />FITNESS\.</);
    assert.match(svg, /font-size="280" fill="#7C3AED" opacity="0.09">△</);
  });
});

describe('fonts', () => {
  test('woffToSfnt unpacks the @fontsource WOFF into a TrueType sfnt', async () => {
    const woff = await fs.readFile(path.join(path.dirname(require.resolve('@fontsource/anton/package.json')), 'files/anton-latin-400-normal.woff'));
    const ttf = woffToSfnt(woff);
    assert.equal(ttf.readUInt32BE(0), 0x00010000, 'TrueType flavor');
    assert.equal(ttf.readUInt16BE(4), woff.readUInt16BE(12), 'same table count');
    assert.ok(ttf.length > woff.length, 'inflated');
    assert.throws(() => woffToSfnt(Buffer.from('not a font')), /WOFF/);
  });
  test('ensureFonts writes the TTFs and a fonts.conf and points FONTCONFIG_FILE at it', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'og-fonts-'));
    const prev = process.env.FONTCONFIG_FILE;
    delete process.env.FONTCONFIG_FILE;
    try {
      const conf = ensureFonts(tmp);
      assert.equal(conf, path.join(tmp, 'fonts.conf'));
      assert.equal(process.env.FONTCONFIG_FILE, conf);
      const files = (await fs.readdir(tmp)).sort();
      assert.deepEqual(files, ['anton-latin-400-normal.ttf', 'fonts.conf', 'jetbrains-mono-latin-400-normal.ttf', 'jetbrains-mono-latin-700-normal.ttf']);
      assert.equal(ensureFonts('/should/not/be/used'), conf, 'a FONTCONFIG_FILE already set wins');
    } finally {
      if (prev === undefined) delete process.env.FONTCONFIG_FILE; else process.env.FONTCONFIG_FILE = prev;
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe('rendering', () => {
  test('renders one OG image per page, returns the URL map, and hits the cache on a rebuild', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'og-render-'));
    try {
      const data = await fixtures();
      const host = await photoHost();
      const opts = { ...data, outDir: path.join(tmp, 'out'), cacheDir: path.join(tmp, 'cache'), siteUrl: 'https://james.ripixel.co.uk/', fetchImpl: host.fetchImpl };
      const first = await renderOgImages(opts);
      assert.deepEqual({ rendered: first.rendered, cached: first.cached, failed: first.failed, images: first.images }, { rendered: 5, cached: 0, failed: 0, images: 5 });
      assert.equal(first.urls.activity['colwick-parkrun-2026-10-17'], 'https://james.ripixel.co.uk/life/share/activity/colwick-parkrun-2026-10-17/landscape-photo-1.jpg');
      assert.equal(first.urls.roundup['week-42-2026'], 'https://james.ripixel.co.uk/life/share/roundup/week-42-2026/landscape-photo-1.jpg');
      assert.equal(first.urls.activity['push-day-2026-10-13'], 'https://james.ripixel.co.uk/life/share/activity/push-day-2026-10-13/landscape-ink.png');
      assert.equal(host.hits.length, 1, 'one distinct picture (the parkrun photo, also the roundups\'), fetched once');

      const sharp = await getSharp();
      const photo = await sharp(path.join(tmp, 'out', 'activity', 'colwick-parkrun-2026-10-17', 'landscape-photo-1.jpg')).metadata();
      assert.deepEqual([photo.format, photo.width, photo.height], ['jpeg', 1200, 630]);
      const ink = await sharp(path.join(tmp, 'out', 'activity', 'push-day-2026-10-13', 'landscape-ink.png')).metadata();
      assert.deepEqual([ink.format, ink.width, ink.height], ['png', 1200, 630]);
      const files = (await fs.readdir(path.join(tmp, 'out'), { recursive: true })).filter((f) => /\.(png|jpg)$/.test(String(f)));
      assert.equal(files.length, 5, 'only the OG image itself, no other backgrounds');

      await fs.rm(path.join(tmp, 'out'), { recursive: true, force: true });
      const second = await renderOgImages(opts);
      assert.deepEqual({ rendered: second.rendered, cached: second.cached }, { rendered: 0, cached: 5 });
      assert.equal(host.hits.length, 1, 'a cached card needs no photo');
      assert.deepEqual(second.hashes, first.hashes, 'stable hash');
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  test('a photo that will not load falls back to the ink card, never a missing OG image', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'og-fail-'));
    try {
      const data = await fixtures();
      const host = await photoHost(/finish-funnel/);
      const only = (/** @type {any} */ j) => j.model.id === 'colwick-parkrun-2026-10-17';
      const r = await renderOgImages({ ...data, only, outDir: path.join(tmp, 'out'), cacheDir: path.join(tmp, 'cache'), fetchImpl: host.fetchImpl });
      assert.ok(r.urls.activity['colwick-parkrun-2026-10-17'].endsWith('/landscape-ink.png'));
      assert.equal(r.dropped, 1);
      const offline = await renderOgImages({ ...data, only, offline: true, outDir: path.join(tmp, 'out2'), cacheDir: path.join(tmp, 'cache2') });
      assert.ok(offline.urls.activity['colwick-parkrun-2026-10-17'].endsWith('/landscape-ink.png'), 'offline: colour');
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  test('fitnessOgImagesTask with no data returns an empty map and warns', async () => {
    const warnings = [];
    const task = fitnessOgImagesTask({ outDir: '/nonexistent/should-not-be-written' });
    const out = await task.run(task.config, { debug: false, globals: {}, logger: { info() {}, warn: (m) => warnings.push(m), error() {}, debug() {} } });
    assert.deepEqual(out, { fitnessOgImages: { activity: {}, event: {}, roundup: {} } });
    assert.equal(warnings.length, 1);
  });
});

describe('roundup life strip (LH4.4)', () => {
  const lifeDoc = async (/** @type {string} */ key) => JSON.parse(await fs.readFile(path.join(FIXTURES, 'life', 'period', `${key}.json`), 'utf8'));
  /** The fixture week plus one synthetic book, so all three blocks have a notable. */
  async function weekWithBook() {
    const doc = await lifeDoc('week-42-2026');
    doc.reading.notable = [{ key: 'b1', kind: 'book', title: 'A Made-Up Atlas', by: 'Nobody', season: null, year: 2023, provider: 'Fixture Books', month: '2026-10', reason: 'book', poster: null }];
    doc.reading.totals = { books: 1, pages: 300 };
    return doc;
  }
  const withLife = async (/** @type {any} */ doc) => {
    const { roundups } = await fixtures();
    return roundupOgModel(roundups[0], { ...roundupCtx(roundups), lifePeriods: doc ? { 'week-42-2026': doc } : {} });
  };

  test('OG model life lines: one per block', async () => {
    const m = await withLife(await weekWithBook());
    assert.deepEqual(m.life, { lines: ['Film · The Invented Harbour', 'Artist · Sample Echoes', 'Book · A Made-Up Atlas'], more: 0 });
  });
  test('more counts what did not fit, outings read "saw"', async () => {
    const doc = await weekWithBook();
    doc.watching.notable.push({ key: 'w2', kind: 'film', title: 'Second Reel', year: 2022, month: '2026-10', reason: 'film' });
    doc.outings = { notable: [{ key: 'o1', kind: 'gig', title: 'The Placeholders', month: '2026-10' }] };
    const m = await withLife(doc);
    assert.equal(m.life.lines.length, 3);
    assert.equal(m.life.more, 2);
    doc.reading.notable = []; doc.watching.notable = doc.watching.notable.slice(0, 1);
    assert.ok((await withLife(doc)).life.lines.includes('Gig · saw The Placeholders'));
  });
  test('no sidecar, no life, and the SVG is the previous output', async () => {
    const m = await withLife(null);
    assert.equal(m.life, null);
    const { life, ...rest } = m;
    assert.equal(buildOgSVG(m, 'ink'), buildOgSVG(rest, 'ink'));
  });
  test('hash changes with life; RENDER_VERSION is lh4.1', async () => {
    assert.equal(RENDER_VERSION, 'lh4.1');
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'share-life-'));
    try {
      const data = await fixtures();
      const run = async (/** @type {any} */ lifePeriods, /** @type {string} */ n) => {
        const r = await renderOgImages({ ...data, lifePeriods, fetchImpl: (await photoHost()).fetchImpl, only: (/** @type {any} */ j) => j.model.id === 'week-42-2026', outDir: path.join(tmp, n, 'out'), cacheDir: path.join(tmp, n, 'cache'), siteUrl: 'https://james.ripixel.co.uk/' });
        return r.hashes['roundup:week-42-2026'];
      };
      const a = await run({}, 'a');
      const b = await run({ 'week-42-2026': await weekWithBook() }, 'b');
      assert.ok(a && b && a !== b);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
  test('the card draws the strip inside its margins', async () => {
    const doc = await weekWithBook();
    doc.watching.notable[0].title = 'An Extremely Long Invented Film Title That Goes On And On Well Past Any Margin';
    for (const key of ['week-42-2026', 'month-09-2026']) {
      const { roundups } = await fixtures();
      const file = roundups.find((/** @type {any} */ f) => f.key === key);
      const m = roundupOgModel(file, { ...roundupCtx(roundups), lifePeriods: { [key]: { ...doc, key } } });
      assert.ok(m.life, key);
      const svg = buildOgSVG(m, 'ink');
      assert.match(svg, /ALSO THIS (WEEK|MONTH)/);
      assert.match(svg, />BOOK · A MADE-UP ATLAS</);
      for (const t of svg.matchAll(/<text x="([\d.]+)" y="[\d.]+"([^>]*)font-size="([\d.]+)"[^>]*?(?:letter-spacing="(-?[\d.]+)")?>([^<]*)</g)) {
        const [, x, attrs, size, ls, body] = t;
        const text = body.replace(/&[a-z]+;/g, '&');
        if (!/^(FILM|ALBUM|BOOK|· ALSO|\+\d+ MORE)/.test(text)) continue;
        const w = monoW(text, Number(size), Number(ls || 0));
        const end = /text-anchor="end"/.test(attrs) ? Number(x) : Number(x) + w;
        assert.ok(end <= OG.w - OG.m + 2, `${key}: "${text}" ends at ${end.toFixed(0)}`);
      }
    }
  });
});
