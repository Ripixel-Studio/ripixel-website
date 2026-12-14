// @ts-check
// Run with `npm test`. Off the clock: the year's non-fitness side, from the box's period sidecar.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { offTheClock, offTheClockParts } from './fitness-off-clock.mjs';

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

describe('off the clock, in four parts (the page)', () => {
  const N = (/** @type {string} */ kind, /** @type {string} */ title, /** @type {string} */ month, /** @type {any} */ extra = {}) => ({ key: title, kind, title, month, reason: 'sustained', ...extra });
  const full = {
    watching: {
      totals: { films: 14, cinema: 6, episodes: 162, hours: 140.0, hoursEstimated: true, youtubeHours: 255.5 },
      notable: [
        N('series', 'Late Show', '2026-12', { poster: 'https://img.test/late.jpg', reason: '3 of 6 episodes into season 2' }),
        N('creator', 'Small Channel', '2026-12', { reason: 'on 4 days across 2 months' }),
        N('creator', 'Big Channel', '2026-11', { reason: 'on 30 days across 9 months' }),
        N('film', 'Early Film', '2026-01', { poster: 'https://img.test/early.jpg', year: 2006, reason: 'streamed on Netflix' }),
        N('film', 'No Poster', '2026-05'),
      ],
    },
    listening: { totals: { tracks: 5514, podcastEpisodes: 304 }, notable: [N('podcast', 'A Pod', '2026-12'), N('artist', 'Band One', '2026-11'), N('artist', 'Band Two', '2026-03')] },
    reading: { totals: { books: 15, pages: 0 }, notable: [N('audiobook', 'A Very Long Audiobook Title That Goes On And On Forever', '2026-12', { by: 'An Author', year: 2021 })] },
    live: { notable: [N('gig', 'Show B', '2026-12'), N('gig', 'Show A', '2026-02')] },
  };

  test('watching: its numbers, posters in the order of the year (only those with a poster), channels by days watched', () => {
    const p = offTheClockParts(full);
    assert.deepEqual(p.watching.numbers.map((x) => [x.key, x.display]), [['films', '14'], ['cinema', '6'], ['episodes', '162'], ['tv', '140'], ['youtube', '256']]);
    assert.equal(p.watching.numbers.find((x) => x.key === 'tv').unit, 'h');
    assert.deepEqual(p.watching.posters.map((x) => x.title), ['Early Film', 'Late Show']);
    assert.equal(p.watching.posters[0].month, 'Jan');
    assert.equal(p.watching.posters[1].reason, '3 of 6 episodes into season 2');
    assert.deepEqual(p.watching.channels.map((x) => [x.title, x.days]), [['Big Channel', 30], ['Small Channel', 4]]);
  });
  test('listening, reading and live: numbers, artists and podcasts, books with authors (clipped), shows in date order', () => {
    const p = offTheClockParts(full);
    assert.deepEqual(p.listening.numbers.map((x) => x.display), ['5,514', '304']);
    assert.deepEqual(p.listening.artists.map((x) => x.title), ['Band Two', 'Band One']);
    assert.deepEqual(p.listening.podcasts.map((x) => x.title), ['A Pod']);
    assert.equal(p.reading.numbers[0].display, '15');
    assert.equal(p.reading.books[0].by, 'An Author');
    assert.ok(p.reading.books[0].title.length <= 44 && p.reading.books[0].title.endsWith('…'));
    assert.deepEqual(p.live.shows.map((x) => [x.title, x.month]), [['Show A', 'Feb'], ['Show B', 'Dec']]);
    assert.equal(p.live.numbers.length, 0, 'gigs have no total: never a count');
  });
  test('a part with nothing is null; no sidecar is null', () => {
    const p = offTheClockParts({ listening: { totals: { tracks: 10 } } });
    assert.equal(p.watching, null);
    assert.equal(p.reading, null);
    assert.equal(p.live, null);
    assert.equal(p.listening.artists.length, 0);
    assert.equal(offTheClockParts(null), null);
    assert.equal(offTheClockParts({}), null);
  });
});

test('posters: at most 12, spread across the year (the first and the last kept), not just the latest', () => {
  const notable = Array.from({ length: 30 }, (_, i) => ({ kind: 'film', title: `F${i}`, month: `2026-${String(1 + Math.floor(i / 2.5)).padStart(2, '0')}`, poster: `https://img.test/${i}.jpg` }));
  const p = offTheClockParts({ watching: { notable } });
  assert.equal(p.watching.posters.length, 12);
  assert.equal(p.watching.posters[0].title, 'F0');
  assert.equal(p.watching.posters[11].title, 'F29');
  assert.ok(new Set(p.watching.posters.map((x) => x.month)).size >= 8, 'many months');
});

describe('the year shelf comes from the books finished that year (the hub shelf)', () => {
  const period = { reading: { totals: { books: 15 }, notable: [
    { kind: 'audiobook', title: 'Still Listening', by: 'A. Author', month: '2026-12' },
  ] } };
  const shelf = [
    { title: 'Late Book', by: 'B. Writer', finished: '2026-11', cover: 'https://m.media-amazon.com/images/I/a.jpg' },
    { title: 'Fourth Wing (Part 1 of 2) (Dramatized Adaptation)', by: 'Rebecca Yarros', finished: '2026-04' },
    { title: 'Fourth Wing (Part 2 of 2) (Dramatized Adaptation)', by: 'Rebecca Yarros', finished: '2026-04' },
    { title: 'Last Year', by: 'C. Old', finished: '2025-12' },
    { title: '', finished: '2026-05' },
  ];

  test('only books finished in the year, earliest first; a book still being heard is not on it', () => {
    const p = offTheClockParts(period, { shelf, year: 2026 });
    assert.deepEqual(p.reading.books.map((b) => b.title), ['Fourth Wing', 'Fourth Wing', 'Late Book']);
    assert.deepEqual(p.reading.books.map((b) => b.part), ['1/2', '2/2', '']);
    assert.equal(p.reading.books[2].month, 'Nov');
  });

  test('the count is the shelf, so the number and the spines agree (page and reel)', () => {
    assert.equal(offTheClockParts(period, { shelf, year: 2026 }).reading.numbers[0].value, 3);
    assert.equal(offTheClock(period, { shelf, year: 2026 }).numbers.find((x) => x.key === 'books').value, 3);
  });

  test('no shelf for the year: the sidecar as before', () => {
    assert.equal(offTheClockParts(period, { shelf: [], year: 2026 }).reading.numbers[0].value, 15);
    assert.equal(offTheClockParts(period).reading.books[0].title, 'Still Listening');
  });
});
