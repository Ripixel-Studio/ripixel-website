// @ts-check
// Run with `npm test` (node:test, no extra dependencies).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildYearReview, ledgerSpan } from './fitness-year-review.mjs';
import { storyContext } from './fitness-roundup-story.mjs';

/** @param {string} slug @param {string} startTime @param {any} [extra] */
const entry = (slug, startTime, extra = {}) => ({ slug, showcaseId: slug, title: slug, activityType: 'ACTIVITY_TYPE_RUN', tag: 'run', startTime, durationSeconds: 3600, distanceMeters: 5000, photoUrls: [], ...extra });
const entries = [
  entry('jan-run', '2026-01-03T09:00:00Z', { locationName: 'Newark, Nottinghamshire, England, United Kingdom', tempC: -2 }),
  entry('jan-gym', '2026-01-04T09:00:00Z', { tag: 'strength', activityType: 'ACTIVITY_TYPE_WEIGHT_TRAINING', distanceMeters: 0, totalWeightKg: 5000 }),
  entry('race-10k', '2026-03-08T09:00:00Z', { title: 'Town 10k', isRace: true, distanceMeters: 10000, durationSeconds: 2865, weatherDescription: 'Light rain', tempC: 8 }),
  entry('summer', '2026-07-09T18:00:00Z', { tempC: 31, locationName: 'Bingham, Nottinghamshire, England, United Kingdom' }),
];
const files = entries.map((e) => ({
  slug: e.slug, entry: e, isRace: Boolean(e.isRace),
  activity: { title: e.title, activityType: e.activityType, startTime: e.startTime, enrichments: e.slug === 'jan-gym' ? { personalRecords: { records: [
    { recordType: 'deadlift_1rm', newValue: 120, previousValue: 110, unit: 'kg' },
    { recordType: 'squat_1rm', newValue: 80, unit: 'kg' }, // the first squat on record: not a PB
    { recordType: 'fastest_marathon', newValue: 17591, previousValue: 20883, unit: 'seconds' }, // broken once: 5:48:03 → 4:53:11
    { recordType: 'hybrid_race_hyrox_wall_balls', newValue: 200, unit: 'seconds' },
  ] } } : {} },
}));
const year = { key: 'year-2026', roundup: { periodType: 'ROUNDUP_PERIOD_TYPE_YEAR', periodStart: '2026-01-01T00:00:00Z', periodEnd: '2027-01-01T00:00:00Z' } };

describe('year in review', () => {
  const ctx = storyContext({ files, entries, roundupFiles: [year] });
  const r = buildYearReview(year, ctx, { upcoming: [{ title: 'Big Race', start: '2027-02-01T09:00:00Z', kind: 'race' }, { title: 'Gym', start: '2027-01-02T09:00:00Z', kind: 'session' }] });

  test('the numbers come from the sessions', () => {
    const n = Object.fromEntries(r.numbers.map((x) => [x.key, x.display]));
    assert.equal(n.sessions, '4');
    assert.equal(n.tonnes, '5');
    assert.equal(n.races, '1');
  });
  test('every day of the year has a square; the race day is starred', () => {
    const days = r.days.cols.flatMap((c) => c.cells).filter((c) => !c.blank);
    assert.equal(days.length, 365);
    assert.equal(days.find((d) => d.day === '2026-03-08').race, true);
  });
  test('every week column is a full stack of seven, the last one padded to its Sunday', () => {
    for (const c of r.days.cols) assert.equal(c.cells.length, 7);
    assert.equal(r.days.cols.at(-1).cells.filter((c) => !c.blank).at(-1).day, '2026-12-31');
  });
  test('twelve months; a month with nothing yet is still being written', () => {
    assert.equal(r.months.length, 12);
    assert.equal(r.months[0].sessions, 2);
    assert.equal(r.months[11].empty, true);
  });
  test('on last year: nothing to compare with, no tile', () => {
    assert.equal(r.vs, null);
  });
  test('PBs: a progression broken once runs from the best before it, not from itself', () => {
    const m = r.pbs.featured.find((x) => x.name === 'MARATHON');
    assert.deepEqual([m.from, m.to, m.change], ['5:48:03', '4:53:11', '−54:52']);
  });
  test('PBs: a first time on record is not a PB, so it is not counted or in the ledger', () => {
    assert.equal(r.numbers.find((x) => x.key === 'pbs').value, 2);
    assert.ok(!r.pbs.ledger.flatMap((g) => g.rows).some((row) => row.name === 'Squat'));
  });
  test('PBs: division-less hybrid race keys are left out; the ledger names the lift', () => {
    assert.equal(r.pbs.total, 2);
    assert.ok(r.pbs.ledger.flatMap((g) => g.rows).some((row) => row.name === 'Deadlift'));
  });
  test('weather and places from the sessions; next year lists only races', () => {
    assert.equal(r.out.weather.hot, 31);
    assert.equal(r.out.weather.cold, -2);
    assert.equal(r.out.weather.rain, 1);
    assert.equal(r.out.places[0].name, 'Newark');
    assert.deepEqual(r.upcoming.map((u) => u.title), ['Big Race']);
  });
  test('the letter speaks from the same figures', () => {
    assert.match(r.letter[0], /4 sessions/);
  });
});

test('the year review stylesheet nests nothing by accident', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = (await readFile(new URL('../personal/assets/styles/main/fitness-year-review.css', import.meta.url), 'utf8'))
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/'[^']*'|"[^"]*"/g, '""');
  let depth = 0;
  const atDepth = [];
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      const head = css.slice(Math.max(css.lastIndexOf('}', i), css.lastIndexOf('{', i - 1), css.lastIndexOf(';', i)) + 1, i).trim();
      if (head.startsWith('@media') || head.startsWith('@container')) atDepth.push(depth);
      depth++;
    } else if (css[i] === '}') {
      depth--;
      assert.ok(depth >= 0, `a stray } at offset ${i}`);
    }
  }
  assert.equal(depth, 0, 'an unclosed {');
  assert.deepEqual(atDepth.filter((d) => d > 0), [], 'a media query inside another block');
});

describe('year in review: bookends, time of day, off the clock', () => {
  const ctx = storyContext({ files, entries, roundupFiles: [year] });
  const period = { listening: { totals: { tracks: 12 } } };
  const r = buildYearReview(year, ctx, { period });
  test('bookends: session #1 and the latest session, numbered', () => {
    assert.equal(r.bookends?.first.n, 1);
    assert.equal(r.bookends?.first.title, 'jan-run');
    assert.equal(r.bookends?.first.date, '3 Jan');
    assert.equal(r.bookends?.last.n, 4);
    assert.equal(r.bookends?.last.title, 'summer');
    assert.equal(r.bookends?.last.typeClass, 'fit-type--run');
  });
  test('bookends: no photo is an empty string', () => {
    assert.equal(r.bookends?.first.photo, '');
  });
  test('bookends: a photo when the gallery is shown', () => {
    const withPhoto = entries.map((e) => (e.slug === 'summer' ? { ...e, photoUrls: ['https://photos.test/s.jpg'] } : e));
    const r2 = buildYearReview(year, storyContext({ files, entries: withPhoto, roundupFiles: [year], showPhotos: true }));
    assert.equal(r2.bookends?.last.photo, 'https://photos.test/s.jpg');
  });
  test('clock: 24 hours in London time, summing to the sessions', () => {
    assert.equal(r.clock?.hours.length, 24);
    assert.equal(r.clock?.hours.reduce((a, b) => a + b, 0), 4);
    assert.equal(r.clock?.hours[19], 1); // 18:00Z in July is 19:00 BST
    assert.equal(r.clock?.hours[9], 3);
  });
  test('clock: the busiest band, as a whole percentage', () => {
    assert.deepEqual(r.clock?.band, { key: 'morning', label: 'Mornings', pct: 75 });
  });
  test('off the clock: from the period passed in, else null', () => {
    assert.equal(r.offClock?.numbers[0].key, 'tracks');
    assert.equal(r.offParts?.listening?.numbers[0].key, 'tracks');
    assert.equal(buildYearReview(year, ctx).offParts, null);
    assert.equal(buildYearReview(year, ctx).offClock, null);
  });
  test('a year with no sessions has no bookends and no clock', () => {
    const empty = { key: 'year-2024', roundup: { ...year.roundup, periodStart: '2024-01-01T00:00:00Z', periodEnd: '2025-01-01T00:00:00Z' } };
    const r3 = buildYearReview(empty, ctx);
    assert.equal(r3.bookends, null);
    assert.equal(r3.clock, null);
  });
});

describe('the ledger: from what to what', () => {
  const ev = (/** @type {number} */ value, /** @type {number|null} */ prev) => ({ value, prev });
  test('broken once: from the best before it, not from itself', () => {
    assert.deepEqual(ledgerSpan([ev(354, 367)], 'seconds'), { from: '6:07', to: '5:54' });
  });
  test('broken several times: from the best before the first break to the last', () => {
    assert.deepEqual(ledgerSpan([ev(100, 90), ev(105, 100), ev(110, 105)], 'kg'), { from: '90 kg', to: '110 kg' });
  });
  test('nothing before it (a first) or a stale previous on the wrong side: just the value, no arrow', () => {
    assert.deepEqual(ledgerSpan([ev(354, null)], 'seconds'), { from: '', to: '5:54', first: true });
    assert.deepEqual(ledgerSpan([ev(354, 300)], 'seconds'), { from: '', to: '5:54' });
    assert.deepEqual(ledgerSpan([ev(12, 12)], 'kg'), { from: '', to: '12 kg' });
  });
});
