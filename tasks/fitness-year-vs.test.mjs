// @ts-check
// Run with `npm test`. On last year: the year's standout gains over the one before.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { yearStats, onLastYear, phrase } from './fitness-year-vs.mjs';

/** @param {string} tag @param {number} n @param {number} mins @param {number} [km] @param {number} [year] */
const sessions = (tag, n, mins, km = 0, year = 2026) => Array.from({ length: n }, (_, i) => ({
  t: Date.UTC(year, i % 12, 1 + (i % 27), 9), e: { slug: `${tag}-${year}-${i}`, tag, durationSeconds: mins * 60, distanceMeters: km * 1000 },
}));

describe('year stats', () => {
  test('totals and per sport: sessions, hours, km, days moving', () => {
    const s = yearStats([...sessions('run', 10, 60, 10), ...sessions('pilates', 4, 30)]);
    assert.equal(s.total.sessions, 14);
    assert.equal(s.total.hours, 12);
    assert.equal(s.total.km, 100);
    assert.deepEqual(s.byTag.run, { sessions: 10, hours: 10, km: 100 });
    assert.equal(s.byTag.pilates.hours, 2);
  });
});

describe('on last year', () => {
  const prev = yearStats([...sessions('run', 40, 60, 10, 2025), ...sessions('strength', 50, 60, 0, 2025), ...sessions('spin', 20, 45, 0, 2025)]);
  const cur = yearStats([...sessions('run', 100, 60, 10), ...sessions('strength', 52, 60), ...sessions('spin', 10, 45), ...sessions('pilates', 137, 50)]);

  test('the standout gains, strongest first, at most one per sport', () => {
    const v = onLastYear(cur, prev, 2025);
    assert.ok(v && v.items.length >= 3);
    assert.equal(v.year, 2025);
    const tags = v.items.map((x) => x.tag).filter(Boolean);
    assert.equal(new Set(tags).size, tags.length, 'one per sport');
    assert.ok(!v.items.some((x) => x.tag === 'spin'), 'a drop is not a gain');
    assert.ok(!v.items.some((x) => x.tag === 'strength'), 'a 4% rise is not a standout');
  });

  test('a sport from nothing reads as new; running gains read in km or as a multiple', () => {
    const v = onLastYear(cur, prev, 2025);
    const pil = v.items.find((x) => x.tag === 'pilates');
    assert.deepEqual({ big: pil.big, what: pil.what, detail: pil.detail, n: pil.n, typeClass: pil.typeClass }, { big: '137', what: 'Pilates sessions', detail: 'none in 2025', n: 137, typeClass: 'fit-type--pilates' });
    const run = v.items.find((x) => x.tag === 'run');
    assert.ok(['+600 km', '2.5×'].includes(run.big), run.big);
  });

  test('wording: a percentage under 2×, a multiple from 2×, distance in km', () => {
    assert.deepEqual(phrase('hours', 'run', 10, 15, 2025), { big: '+50%', what: 'more time running', detail: '10 h → 15 h' });
    assert.deepEqual(phrase('hours', 'run', 10, 25, 2025), { big: '2.5×', what: 'as much time running', detail: '10 h → 25 h' });
    assert.deepEqual(phrase('km', 'run', 100, 650, 2025), { big: '+550 km', what: 'more running', detail: '100 km → 650 km' });
    assert.deepEqual(phrase('sessions', 'strength', 40, 60, 2025), { big: '+50%', what: 'more strength sessions', detail: '40 → 60' });
    assert.deepEqual(phrase('pbs', '', 100, 512, 2025), { big: '5×', what: 'as many PBs', detail: '100 → 512' });
  });

  test('a sport barely done the year before reads as new, not as a silly multiple', () => {
    const p = yearStats([...sessions('run', 40, 60, 10, 2025), ...sessions('pilates', 1, 50, 0, 2025)]);
    const c = yearStats([...sessions('run', 40, 60, 10), ...sessions('pilates', 137, 50)]);
    const pil = onLastYear(c, p, 2025).items.find((x) => x.tag === 'pilates');
    assert.deepEqual({ big: pil.big, detail: pil.detail }, { big: '137', detail: 'just 1 in 2025' });
  });

  test('running is not crowded out by small sports with big ratios; one whole-year line at most', () => {
    const p = yearStats([...sessions('run', 70, 33, 5, 2025), ...sessions('strength', 43, 40, 0, 2025), ...sessions('class', 52, 43, 0, 2025),
      ...sessions('spin', 11, 45, 17, 2025), ...sessions('hybrid', 12, 45, 0, 2025), ...sessions('yoga', 1, 60, 0, 2025)]);
    const c = yearStats([...sessions('run', 99, 47, 7), ...sessions('strength', 110, 41, 0), ...sessions('class', 54, 43, 0),
      ...sessions('spin', 29, 35, 0), ...sessions('hybrid', 111, 52, 0), ...sessions('pilates', 137, 52, 0), ...sessions('yoga', 15, 64, 0)]);
    const v = onLastYear(c, p, 2025);
    assert.ok(v.items.some((x) => x.tag === 'run' && x.metric === 'km'), JSON.stringify(v.items.map((x) => [x.tag, x.metric, x.big])));
    assert.ok(v.items.filter((x) => !x.tag).length <= 1);
    assert.ok(!v.items.some((x) => !x.tag && x.metric === 'km'), 'no whole-year distance: indoor bikes stopped logging km');
  });

  test('no year before it (or too little of one): no tile', () => {
    assert.equal(onLastYear(cur, yearStats([]), 2025), null);
    assert.equal(onLastYear(cur, yearStats(sessions('run', 5, 60, 10, 2025)), 2025), null);
  });
});
