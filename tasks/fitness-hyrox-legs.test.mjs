// @ts-check
// Run with `npm test` (node:test, no extra dependencies).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { raceTrace, raceHeart, raceLegs, legRanks, legMedia } from './fitness-hyrox-legs.mjs';
import { validateLegMedia } from './fitness-fetch.mjs';
import { buildHyroxHistory, buildRaceView } from './fitness-hyrox.mjs';
import { buildActivityView } from './fitness-activity-views.mjs';

const STATIONS = [['skierg', 'SkiErg'], ['sled_push', 'Sled Push'], ['sled_pull', 'Sled Pull'], ['burpee_broad_jump', 'Burpee Broad Jumps'], ['rowing', 'Row'], ['farmers_carry', 'Farmers Carry'], ['sandbag_lunges', 'Sandbag Lunges'], ['wall_balls', 'Wall Balls']];

/**
 * A race laid out for real: runs of `run` s, stations of `stn` s, 30 s of Roxzone either
 * side of each station; HR 150 on runs and 175 on stations in a 5 s trace.
 */
function raceFile({ slug, date, event, run, stn, trace = true }) {
  const segments = [];
  let t = 0;
  STATIONS.forEach(([key, label], i) => {
    segments.push({ key: `run_${i + 1}`, label: `Run ${i + 1}`, isRun: true, durationSeconds: run + i, startOffsetSeconds: t, avgHr: 150, maxHr: 158 });
    t += run + i + 30;
    segments.push({ key, label, isRun: false, durationSeconds: stn, startOffsetSeconds: t, avgHr: 175, maxHr: 182 });
    t += stn + 30;
  });
  const end = t - 30;
  const bpm = Array.from({ length: Math.ceil(end / 5) }, (_, i) => {
    const at = i * 5 + 2;
    const s = segments.find((x) => at >= x.startOffsetSeconds && at < x.startOffsetSeconds + x.durationSeconds);
    return s ? (s.isRun ? 150 : 175) : 120;
  });
  const total = segments.reduce((a, s) => a + s.durationSeconds, 0) + 15 * 30;
  return {
    slug,
    activity: { title: `Hyrox ${event}`, startTime: date, enrichments: {} },
    entry: { showcaseId: slug, startTime: date },
    series: {},
    race: {
      raceType: 'hyrox', division: { key: 'men_open', label: "Open Men's Solo" }, isSimulation: false, event,
      totalSeconds: total, runSeconds: 0, stationSeconds: 0, roxzoneSeconds: 450, splitSource: 'official',
      startsEstimated: false, hasHeartRate: true, segments,
      ...(trace ? { hrTrace: { stepSeconds: 5, bpm } } : {}),
    },
  };
}

const older = raceFile({ slug: 'olympia', date: '2026-03-28T10:00:00Z', event: 'London Olympia', run: 280, stn: 240 });
const newer = raceFile({ slug: 'excel', date: '2026-12-03T10:00:00Z', event: 'London Excel', run: 260, stn: 250 });

test('raceTrace reads the 5 s trace, and falls back to the coarse series', () => {
  const t = raceTrace(newer.race, {});
  assert.ok(t);
  assert.equal(t.step, 5);
  assert.equal(t.fine, true);
  assert.equal(t.bpm[0], 150);

  const coarse = raceTrace({ segments: [] }, { heartRate: [100, 120, 140], elapsedS: [0, 60, 120] });
  assert.ok(coarse);
  assert.equal(coarse.fine, false);
  assert.equal(coarse.step, 15);
  assert.equal(coarse.bpm[0], 103); // 7.5 s along a 100 → 120 minute
  assert.equal(raceTrace({}, {}), null);
});

test('raceHeart lays a band under the line for every run and station, in race order', () => {
  const h = raceHeart(newer.race, raceTrace(newer.race, {}));
  assert.ok(h);
  assert.equal(h.bands.length, 16);
  assert.equal(h.bands[0].isRun, true);
  assert.equal(h.bands[1].short, 'SKI');
  assert.equal(h.bands[0].x, 0);
  // Bands never overlap and stay inside the chart.
  for (let i = 1; i < h.bands.length; i++) assert.ok(h.bands[i].x >= h.bands[i - 1].x + h.bands[i - 1].w - 0.02);
  const last = h.bands[15];
  assert.ok(last.x + last.w <= 100.01);
  assert.match(h.bands[1].title, /SkiErg 4:10 · avg 175 bpm, max 182 bpm/);
  assert.equal(h.note, '');
});

test('raceLegs: one card per leg, pace first for runs, PB venue by event name, HR by zone', () => {
  const history = buildHyroxHistory([older, newer]);
  const view = buildRaceView(newer, history);
  assert.ok(view);
  const standing = history.bySlug.get('excel');
  const legs = raceLegs({
    race: newer.race, rows: view.rows, standing, counts: true, trace: raceTrace(newer.race, {}), maxHr: 190,
    media: { skierg: { type: 'image', url: 'https://storage.googleapis.com/b/site/james/hyrox-legs/a.jpg' }, run_2: { type: 'video', url: 'https://storage.googleapis.com/b/v.mp4', poster: 'https://storage.googleapis.com/b/p.jpg' } }, ranks: legRanks(history, 'excel'), divisionLabel: "Open Men's Solo",
    whereOf: (s) => String(history.races.get(s)?.file?.race?.event || ''),
  });
  assert.equal(legs.length, 16);
  const [run1, ski] = legs;
  assert.equal(run1.kicker, 'run 1 of 8');
  assert.equal(ski.kicker, 'station 1 of 8');
  assert.equal(ski.photo, 'https://storage.googleapis.com/b/site/james/hyrox-legs/a.jpg');
  assert.equal(ski.video, null);
  assert.equal(run1.photo, '');
  assert.deepEqual(legs[2].video, { url: 'https://storage.googleapis.com/b/v.mp4', poster: 'https://storage.googleapis.com/b/p.jpg' });
  assert.equal(legs[2].photo, '');
  // Run 1: 260 vs 280 → a PB on the clock, 1st of 2.
  assert.equal(run1.isPB, true);
  assert.equal(run1.rank, '1st of 2');
  assert.match(run1.words, /^(Pace PB|Effective pace)/);
  assert.match(run1.words, /On the clock, a PB by 0:20 over the 4:40 from London Olympia\./);
  assert.match(run1.words, /Quickest run of the race/);
  // SkiErg: 250 vs 240 → 0:10 off, 2nd of 2; the words name the event, not the title.
  assert.equal(ski.deltaTone, 'loss');
  assert.equal(ski.rank, '2nd of 2');
  assert.match(ski.words, /^0:10 off the PB of 4:00 from London Olympia\./);
  assert.match(ski.words, /Heart averaged 175 \(max\)/);
  // The leg's own trace, banded by zone (175 of 190 is Z4 threshold ≥ 80 %).
  assert.ok(ski.spark);
  assert.ok(ski.spark.bands.every((b) => b.zone === 4 || b.zone === 5));
  assert.equal(ski.avgHr, 175);
  assert.equal(ski.hot, '100%');
});

test('raceLegs without heart rate still gives cards, with no trace and no heart words', () => {
  const bare = structuredClone(older);
  delete bare.race.hrTrace;
  for (const s of bare.race.segments) { delete s.avgHr; delete s.maxHr; }
  const history = buildHyroxHistory([bare]);
  const view = buildRaceView(bare, history);
  const legs = raceLegs({ race: bare.race, rows: view.rows, standing: history.bySlug.get('olympia'), counts: true, trace: null, maxHr: 190, divisionLabel: "Open Men's Solo" });
  assert.equal(legs.length, 16);
  assert.equal(legs[1].spark, null);
  assert.equal(legs[1].avgHr, 0);
  assert.doesNotMatch(legs[1].words, /Heart/);
  // A first race in the division says so once, in the race header, not on every leg.
  assert.equal(legs[1].words, '');
  assert.equal(legs[1].rank, '');
});

test('legRanks only counts races in the division up to this one', () => {
  const history = buildHyroxHistory([older, newer]);
  assert.deepEqual(legRanks(history, 'olympia').skierg, { pos: 1, of: 1 });
  assert.deepEqual(legRanks(history, 'excel').skierg, { pos: 2, of: 2 });
  assert.deepEqual(legRanks(history, 'nope'), {});
});

test('hyrox-legs.json: validated, bad entries dropped, looked up by race', () => {
  const U = 'https://storage.googleapis.com/fitglue-server-prod-showcase-assets/site/james/hyrox-legs/';
  const doc = validateLegMedia({ schemaVersion: 1, races: {
    excel: { legs: {
      skierg: { type: 'image', url: `${U}aa.jpg`, w: 1000, h: 750 },
      run_3: { type: 'video', url: `${U}bb.mp4`, poster: `${U}bb.jpg` },
      run_4: { type: 'video', url: `${U}cc.mp4` },              // no poster
      'Bad Key': { type: 'image', url: `${U}dd.jpg` },
      rowing: { type: 'image', url: 'http://evil.example/x.jpg' },
    } },
    '../etc': { legs: { skierg: { type: 'image', url: `${U}ee.jpg` } } },
  } });
  assert.deepEqual(Object.keys(doc.races), ['excel']);
  assert.deepEqual(Object.keys(doc.races.excel.legs).sort(), ['run_3', 'skierg']);
  assert.deepEqual(doc.races.excel.legs.skierg, { type: 'image', url: `${U}aa.jpg`, w: 1000, h: 750 });
  assert.equal(validateLegMedia({ races: {} }), null);
  assert.equal(legMedia(doc, 'excel').run_3.type, 'video');
  assert.deepEqual(legMedia(doc, 'olympia'), {});
  assert.deepEqual(legMedia(null, 'excel'), {});
});

test('the activity page carries legs for a race, and the heart card drops its own chart', () => {
  const history = buildHyroxHistory([older, newer]);
  const file = { ...newer, series: { heartRate: [150, 160, 170], elapsedS: [0, 2000, 4000] } };
  const { act } = buildActivityView(file, {}, { hyrox: history, maxHr: 190, legMedia: null });
  assert.ok(act.legs);
  assert.equal(act.legs.cards.length, 16);
  assert.ok(act.legs.heart);
  assert.equal(act.heart?.chart ?? null, null);
});
