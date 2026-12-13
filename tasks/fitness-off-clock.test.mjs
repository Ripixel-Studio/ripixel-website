// @ts-check
// Run with `npm test`. Off the clock: the year's non-fitness side, from the box's period sidecar.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { offTheClock } from './fitness-off-clock.mjs';

const period = {
  watching: { totals: { films: 13, cinema: 6, episodes: 157 } },
  listening: { totals: { tracks: 5510, podcastEpisodes: 300 } },
  reading: { totals: { books: 15, pages: 0 } },
  live: { notable: [{ kind: 'gig', title: 'Wankernomics' }] },
};

describe('off the clock', () => {
  test('no sidecar, nothing to say', () => {
    assert.equal(offTheClock(null), null);
    assert.equal(offTheClock(undefined), null);
  });
  test('the numbers, in order, zeros left out, displayed with separators', () => {
    const o = offTheClock(period);
    assert.deepEqual(o?.numbers.map((n) => n.key), ['tracks', 'podcasts', 'books', 'films', 'cinema']);
    assert.equal(o?.numbers[0].value, 5510);
    assert.equal(o?.numbers[0].display, '5,510');
    assert.ok(!o?.numbers.some((n) => n.value === 0));
  });
  test('saw: the live notables by title', () => {
    assert.deepEqual(offTheClock(period)?.saw, ['Wankernomics']);
  });
  test('saw: at most six, long titles clipped to 40 with an ellipsis', () => {
    const long = 'A'.repeat(60);
    const o = offTheClock({ live: { notable: Array.from({ length: 9 }, (_, i) => ({ kind: 'gig', title: i ? `Gig ${i}` : long })) } });
    assert.equal(o?.saw.length, 6);
    assert.equal(o?.saw[0].length, 40);
    assert.ok(o?.saw[0].endsWith('…'));
  });
  test('the older outings key still counts as live', () => {
    assert.deepEqual(offTheClock({ outings: { notable: [{ kind: 'cinema', title: 'Dune' }] } })?.saw, ['Dune']);
  });
  test('notables: kind and title from watching, listening and reading, at most four', () => {
    const o = offTheClock({ ...period, watching: { totals: {}, notable: [{ kind: 'series', title: 'The Body' }] }, listening: { totals: { tracks: 3 }, notable: [{ kind: 'podcast', title: 'Fin vs History' }] } });
    assert.deepEqual(o?.notables, [{ kind: 'TV', title: 'The Body' }, { kind: 'podcast', title: 'Fin vs History' }]);
  });
  test('no numbers and no live notables: null', () => {
    assert.equal(offTheClock({ watching: { totals: { films: 0 } }, live: { notable: [] } }), null);
  });
});
