// @ts-check
// Run with `npm test`. The year in review, shareable (tasks/fitness-year-share.mjs): the
// deck model, the year card's numbers, and rendering the reel (Remotion, injected here;
// tasks/fitness-year-reel.test.mjs renders for real) with its cache.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { yearDeckModel, monthBlocks, withYearReview, pickTickets, pickProgressions, renderYearDeck, inkOf } from './fitness-year-share.mjs';
import { buildYearReview } from './fitness-year-review.mjs';
import { storyContext } from './fitness-roundup-story.mjs';
import { getSharp } from '../scripts/generate-og-images.mjs';
import { TYPE_INKS } from './fitness-theme.mjs';
import { ogJobs } from './fitness-og-images.mjs';

/** @param {string} slug @param {string} startTime @param {any} [extra] */
const entry = (slug, startTime, extra = {}) => ({ slug, showcaseId: slug, title: slug, activityType: 'ACTIVITY_TYPE_RUN', tag: 'run', startTime, durationSeconds: 3600, distanceMeters: 5000, photoUrls: [], ...extra });
const entries = [
  entry('jan-run', '2026-01-03T09:00:00Z', { locationName: 'Testville, Shire, England, United Kingdom', tempC: -2 }),
  entry('jan-gym', '2026-01-04T09:00:00Z', { tag: 'strength', activityType: 'ACTIVITY_TYPE_WEIGHT_TRAINING', distanceMeters: 0, totalWeightKg: 5000 }),
  entry('race-10k', '2026-03-08T09:00:00Z', { title: 'Town 10k & Fun Run', isRace: true, distanceMeters: 10000, durationSeconds: 2865, photoUrls: ['https://photos.test/race.jpg'] }),
  entry('summer', '2026-07-09T18:00:00Z', { tempC: 31, photoUrls: ['https://photos.test/summer.jpg'] }),
];
const files = entries.map((e) => ({
  slug: e.slug, entry: e, isRace: Boolean(e.isRace),
  activity: { title: e.title, activityType: e.activityType, startTime: e.startTime, enrichments: e.slug === 'jan-gym' ? { personalRecords: { records: [
    { recordType: 'deadlift_1rm', newValue: 120, previousValue: 110, unit: 'kg' },
  ] } } : {} },
}));
const yearFile = { key: 'year-2026', roundup: { periodType: 'ROUNDUP_PERIOD_TYPE_YEAR', periodStart: '2026-01-01T00:00:00Z', periodEnd: '2027-01-01T00:00:00Z' } };
const review = buildYearReview(yearFile, storyContext({ files, entries, roundupFiles: [yearFile], showPhotos: true }), {
  upcoming: [{ title: 'Big Race', start: '2027-02-01T09:00:00Z', kind: 'race' }],
});

/** The review with a race ticket and a parkrun strip (a four-session year has neither of its own). */
const withRaces = { ...review, races: { ...review.races, tickets: [{ title: 'Town 10k & Fun Run', value: '47:45', unit: '', date: 'Sun 8 Mar', pb: true, stamp: '10K', typeClass: 'fit-type--run' }], parkrun: { count: 3, best: '22:10', courses: 1 } } };

describe('the deck model', () => {
  const deck = yearDeckModel(withRaces, { siteUrl: 'https://example.test/', url: '/life/roundup/year-2026' });

  test('the link, and every card numbered out of the deck', () => {
    assert.equal(deck.link, 'example.test/life/roundup/year-2026');
    assert.equal(deck.href, 'https://example.test/life/roundup/year-2026');
    assert.deepEqual(deck.cards.map((c) => c.n), deck.cards.map((_, i) => i + 1));
    assert.ok(deck.cards.every((c) => c.outOf === deck.cards.length));
    assert.deepEqual(deck.cards.map((c) => c.id), ['cover', 'start', 'numbers', 'days', 'arc', 'clock', 'races', 'pbs', 'mix', 'awards', 'next']);
    assert.equal(deck.cards[0].id, 'cover');
    assert.equal(deck.cards[deck.cards.length - 1].id, 'next');
  });
  test('the cards come from the review: numbers, races, PBs, awards, next year', () => {
    const by = Object.fromEntries(deck.cards.map((c) => [c.id, c]));
    assert.equal(by.numbers.numbers[0].display, '4');
    assert.equal(by.races.tickets[0].title, 'Town 10k & Fun Run');
    assert.equal(by.races.tickets[0].pb, true);
    assert.equal(by.races.parkrun.count, 3);
    assert.equal(by.pbs.total, '1');
    assert.ok(by.awards.awards.length >= 1 && by.awards.awards.length <= 4);
    assert.deepEqual(by.next.upcoming.map((/** @type {any} */ u) => u.title), ['Big Race']);
    assert.equal(by.next.nextYear, 2027);
  });
  test('a card with nothing to say is left out and the rest renumbered', () => {
    const quiet = yearDeckModel({ ...withRaces, races: { tickets: [], parkrun: null }, pbs: { total: 0 }, awards: [] });
    assert.deepEqual(quiet.cards.map((c) => c.id), ['cover', 'start', 'numbers', 'days', 'arc', 'clock', 'mix', 'next']);
    assert.equal(quiet.cards[7].n, 8);
    assert.equal(quiet.cards[7].outOf, 8);
  });
  test('every day of the year in month blocks, each month starting on its weekday', () => {
    const months = monthBlocks(review.days, 2026);
    assert.equal(months.length, 12);
    assert.equal(months.reduce((t, m) => t + m.days.length, 0), 365);
    assert.equal(months[0].lead, 3); // 1 Jan 2026 was a Thursday
    assert.equal(months[2].days[7].race, true); // 8 March
    assert.equal(months[0].days[2].ink, TYPE_INKS.run.type);
  });
  test('tickets: PBs and big races first, shown in date order; progressions: short run, long run, a lift', () => {
    const t = [{ title: 'a' }, { title: 'b', pb: true }, { title: 'c', stamp: 'MARATHON' }, { title: 'd' }];
    assert.deepEqual(pickTickets(t, 2).map((x) => x.title), ['b', 'c']);
    const f = (/** @type {string} */ name, /** @type {string} */ from) => ({ name, from, to: from, d: 'M0,0', w: 300, h: 120 });
    assert.deepEqual(pickProgressions([f('5K', '25:00'), f('10K', '50:00'), f('MARATHON', '4:00:00'), f('Squat', '80 kg')]).map((x) => x.name), ['5K', 'MARATHON', 'Squat']);
  });
  test('every scene when everything is there, Off the clock before Next issue', () => {
    const full = yearDeckModel({ ...withRaces, offClock: { numbers: [{ key: 'tracks', value: 5510, display: '5,510', label: 'tracks played' }], saw: ['Wankernomics'], notables: [] } });
    assert.deepEqual(full.cards.map((c) => c.id), ['cover', 'start', 'numbers', 'days', 'arc', 'clock', 'races', 'pbs', 'mix', 'awards', 'offclock', 'next']);
    const off = full.cards.find((c) => c.id === 'offclock');
    assert.equal(off.label, 'Off the clock');
    assert.deepEqual(off.saw, ['Wankernomics']);
  });
  test('start: session #1 and the latest, with inks; no photo is an empty string', () => {
    const start = deck.cards.find((c) => c.id === 'start');
    assert.equal(start.label, 'It all started');
    assert.equal(start.first.n, 1);
    assert.equal(start.last.n, 4);
    assert.equal(start.first.ink, TYPE_INKS.run.type);
    assert.equal(typeof start.first.photo, 'string');
    const noPhoto = yearDeckModel({ ...withRaces, bookends: { first: { ...withRaces.bookends.first, photo: '' }, last: withRaces.bookends.last } });
    assert.equal(noPhoto.cards.find((c) => c.id === 'start').first.photo, '');
  });
  test('clock: the hours, the band, the earliest start and the favourite day from the awards', () => {
    const c = deck.cards.find((x) => x.id === 'clock');
    assert.equal(c.label, 'Go-to time');
    assert.equal(c.hours.length, 24);
    assert.equal(c.band.label, withRaces.clock.band.label);
    const early = withRaces.awards.find((/** @type {any} */ a) => a.stamp === 'ALARM CLOCK');
    assert.equal(c.earliest?.value ?? null, early ? early.value : null);
    const fav = withRaces.awards.find((/** @type {any} */ a) => a.stamp === 'FAVOURITE DAY');
    assert.equal(c.favourite?.title ?? null, fav ? fav.title : null);
  });
  test('mix: sessions per sport, most first; left out for a one-sport year', () => {
    const m = deck.cards.find((c) => c.id === 'mix');
    assert.equal(m.label, 'The mix');
    assert.ok(m.bars.length >= 2 && m.bars.length <= 6);
    assert.ok(m.bars[0].n >= m.bars[1].n);
    const oneSport = yearDeckModel({ ...withRaces, days: { ...withRaces.days, legend: [withRaces.days.legend[0]] } });
    assert.ok(!oneSport.cards.some((c) => c.id === 'mix'));
  });
  test('scenes without their data are left out: no bookends, no clock, no off the clock', () => {
    const bare = yearDeckModel({ ...withRaces, bookends: null, clock: null, offClock: null });
    assert.ok(!bare.cards.some((c) => ['start', 'clock', 'offclock'].includes(c.id)));
  });
  test('long text is clipped: race titles to 34, award subs to 44, with an ellipsis', () => {
    const long = 'Great North Midlands Ultra Endurance Challenge Fun Run';
    const d = yearDeckModel({ ...withRaces, races: { ...withRaces.races, tickets: [{ ...withRaces.races.tickets[0], title: long }] },
      awards: [{ stamp: 'MARATHON EFFORT', title: 'Longest session', value: '6h', sub: 'x'.repeat(80) }] });
    const t = d.cards.find((c) => c.id === 'races').tickets[0].title;
    assert.equal(t.length, 34);
    assert.ok(t.endsWith('…'));
    const sub = d.cards.find((c) => c.id === 'awards').awards[0].sub;
    assert.equal(sub.length, 44);
  });
  test('inks by tag class', () => {
    assert.equal(inkOf('fit-type--strength'), TYPE_INKS.strength.type);
    assert.equal(inkOf('nonsense'), TYPE_INKS.other.type);
  });
});

describe('the year card and og:image', () => {
  test('withYearReview: the review\'s totals, every day on the heatmap, the cover photos', () => {
    const model = { kind: 'roundup', id: 'year-2026', totals: [{ value: '0', label: 'sessions' }], photos: [], calendar: { type: 'year', days: [] } };
    const m = withYearReview(model, review);
    assert.deepEqual(m.totals.map((/** @type {any} */ t) => t.value), ['4', '4', '20', '1']);
    assert.equal(m.calendar.days.length, 365);
    assert.equal(m.calendar.months.length, 12);
    assert.equal(m.calendar.days.filter((/** @type {any} */ d) => d.level > 0).length, 4);
    assert.equal(m.photos[0], 'https://photos.test/race.jpg');
    assert.equal(withYearReview(model, null), model);
  });
  test('ogJobs: the year roundup\'s og:image takes the review\'s numbers', () => {
    const plain = ogJobs({ roundups: [yearFile], index: {} });
    const jobs = ogJobs({ roundups: [yearFile], index: {}, yearReviews: new Map([['year-2026', review]]) });
    assert.notEqual(plain[0].model.totals[0]?.value, '4');
    assert.equal(jobs[0].model.totals[0].value, '4');
    assert.equal(jobs[0].model.totals[0].label, 'sessions');
  });
});

describe('rendering the reel', () => {
  /** @type {string[]} */
  const hits = [];
  /** @param {RegExp} fail */
  const photoHost = async (fail) => {
    const sharp = await getSharp();
    const jpeg = await sharp({ create: { width: 300, height: 400, channels: 3, background: '#3a6' } }).jpeg().toBuffer();
    return /** @type {typeof fetch} */ (/** @type {unknown} */ (async (/** @type {string} */ url) => {
      hits.push(String(url));
      return fail.test(String(url)) ? new Response('nope', { status: 404 }) : new Response(jpeg, { status: 200 });
    }));
  };
  /** A renderReel stand-in: writes what the real one writes, counts its calls. @param {{ throws?: boolean }} [o] */
  const stub = (o = {}) => {
    const s = { calls: 0, decks: /** @type {any[]} */ ([]) };
    s.render = /** @type {any} */ (async (/** @type {any} */ a) => {
      s.calls++;
      s.decks.push(a.deck);
      if (o.throws) throw new Error('Chrome fell over');
      await fs.mkdir(a.outDir, { recursive: true });
      const cards = [];
      for (const [i, c] of a.deck.cards.entries()) {
        const p = path.join(a.outDir, `story-${String(i + 1).padStart(2, '0')}.png`);
        await fs.writeFile(p, `png ${c.id}`);
        cards.push({ path: p, n: i + 1, id: c.id });
      }
      await fs.writeFile(path.join(a.outDir, 'reel.mp4'), 'reel');
      await fs.writeFile(path.join(a.outDir, 'story-1.mp4'), 's1');
      await fs.writeFile(path.join(a.outDir, 'story-2.mp4'), 's2');
      return { reel: { path: path.join(a.outDir, 'reel.mp4'), seconds: 77 }, story: [{ path: path.join(a.outDir, 'story-1.mp4'), seconds: 55, part: 1 }, { path: path.join(a.outDir, 'story-2.mp4'), seconds: 22, part: 2 }], cards };
    });
    return s;
  };
  /** @param {string} tmp @param {any} [extra] */
  const optsFor = (tmp, extra = {}) => ({ key: 'year-2026', outDir: path.join(tmp, 'out'), cacheDir: path.join(tmp, 'cache'), siteUrl: 'https://example.test', offline: true, chrome: '/fake/chrome', serveUrl: '/fake/bundle', ...extra });

  test('a first call renders: cards, the Reel and the Story parts, copied out with their URLs', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'yrdeck-'));
    try {
      const s = stub();
      const r = await renderYearDeck(review, { ...optsFor(tmp), render: s.render });
      assert.equal(s.calls, 1);
      assert.ok(r.rendered > 0);
      assert.equal(r.count, yearDeckModel(review).cards.length);
      assert.ok(r.cards[0].url.endsWith('roundup/year-2026/story-01.png'));
      assert.equal(r.cards[0].file, 'year-2026-01-cover.png');
      assert.ok(r.video);
      assert.equal(r.video.story.length, 2);
      assert.equal(r.video.reel.url, '/life/share/roundup/year-2026/reel.mp4');
      assert.equal(r.video.reel.file, 'year-2026-reel.mp4');
      assert.equal(r.video.reel.seconds, 77);
      assert.equal(r.video.reel.poster, r.cards[0].url);
      assert.deepEqual(r.video.story.map((x) => [x.url, x.file, x.part]), [
        ['/life/share/roundup/year-2026/story-1.mp4', 'year-2026-story-1.mp4', 1],
        ['/life/share/roundup/year-2026/story-2.mp4', 'year-2026-story-2.mp4', 2],
      ]);
      assert.equal(await fs.readFile(path.join(tmp, 'out', 'roundup', 'year-2026', 'reel.mp4'), 'utf8'), 'reel');
      assert.equal(await fs.readFile(path.join(tmp, 'out', 'roundup', 'year-2026', 'story-01.png'), 'utf8'), 'png cover');
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  test('the same deck again is a cache hit: no render, everything copied from the cache', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'yrdeck-'));
    try {
      const s = stub();
      const first = await renderYearDeck(review, { ...optsFor(tmp), render: s.render });
      await fs.rm(path.join(tmp, 'out'), { recursive: true });
      const again = await renderYearDeck(review, { ...optsFor(tmp), render: s.render });
      assert.equal(s.calls, 1);
      assert.equal(again.cached, first.count);
      assert.equal(again.rendered, 0);
      assert.equal(again.video?.story.length, 2);
      assert.equal(await fs.readFile(path.join(tmp, 'out', 'roundup', 'year-2026', 'story-2.mp4'), 'utf8'), 's2');
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  test('a changed number misses the cache and renders again', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'yrdeck-'));
    try {
      const s = stub();
      await renderYearDeck(review, { ...optsFor(tmp), render: s.render });
      const more = { ...review, numbers: review.numbers.map((/** @type {any} */ n, /** @type {number} */ i) => (i ? n : { ...n, value: n.value + 1, display: String(n.value + 1) })) };
      await renderYearDeck(more, { ...optsFor(tmp), render: s.render });
      assert.equal(s.calls, 2);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  test('a render that throws: no cards, no video, and no rejection', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'yrdeck-'));
    try {
      /** @type {string[]} */
      const warned = [];
      const logger = { info() {}, debug() {}, error() {}, warn: (/** @type {string} */ m) => warned.push(m) };
      const r = await renderYearDeck(review, { ...optsFor(tmp), render: stub({ throws: true }).render, logger });
      assert.equal(r.cards.length, 0);
      assert.equal(r.video, null);
      assert.ok(warned.some((m) => /Year deck year-2026: render failed: Chrome fell over/.test(m)), warned.join('\n'));
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  test('deck.json: the props it rendered, photos as data URIs, a photo that will not load as ""', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'yrdeck-'));
    try {
      const s = stub();
      await renderYearDeck(review, { ...optsFor(tmp, { offline: false, fetchImpl: await photoHost(/summer/) }), render: s.render });
      const deck = JSON.parse(await fs.readFile(path.join(tmp, 'cache', 'roundup', 'year-2026', 'deck.json'), 'utf8'));
      assert.deepEqual(deck, s.decks[0]);
      const photos = deck.cards.find((/** @type {any} */ c) => c.id === 'cover').photos;
      assert.ok(hits.some((u) => /race\.jpg/.test(u)));
      assert.ok(photos.some((/** @type {any} */ p) => p.url.startsWith('data:image/jpeg;base64,')), 'the race photo embedded');
      assert.ok(photos.every((/** @type {any} */ p) => p.url === '' || p.url.startsWith('data:')), 'no remote URL reaches Chrome');
      const start = deck.cards.find((/** @type {any} */ c) => c.id === 'start');
      for (const s2 of [start.first, start.last]) assert.ok(s2.photo === '' || s2.photo.startsWith('data:'));
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe('final review fixes', () => {
  const tk = (/** @type {number} */ i) => ({ title: `Race ${i}`, value: '1:00:00', unit: '', date: `Sun ${i} Mar`, pb: false, stamp: 'MARATHON', typeClass: 'fit-type--run' });
  test('races: five tickets whether or not there is a parkrun strip, the rest counted in "more"', () => {
    const r = { ...review, races: { ...review.races, tickets: Array.from({ length: 8 }, (_, i) => tk(i)), parkrun: null } };
    const c = yearDeckModel(r).cards.find((x) => x.id === 'races');
    assert.equal(c.tickets.length, 5);
    assert.equal(c.more, 3);
  });
  test('next issue: only races in the next year', () => {
    const r = buildYearReview(yearFile, storyContext({ files, entries, roundupFiles: [yearFile], showPhotos: true }), {
      upcoming: [{ title: 'Next Year Race', start: '2027-02-01T09:00:00Z', kind: 'race' }, { title: 'Two Years On', start: '2028-03-01T09:00:00Z', kind: 'race' }],
    });
    assert.deepEqual(r.upcoming.map((/** @type {any} */ u) => u.title), ['Next Year Race']);
  });
});

describe('the regulars in the reel: Hyrox on its own card, the rest together', () => {
  const seg = (/** @type {boolean} */ isRun, /** @type {number} */ left) => ({ label: isRun ? 'Run' : 'SkiErg', isRun, time: '4:00', left, w: 5 });
  const lane = (/** @type {string} */ title, /** @type {string} */ time, /** @type {number} */ width, division = 'Solo') => ({ title, sub: `Open Men's ${division}`, division, date: '28 Mar', time, width, segs: [seg(true, 0), seg(false, 6)], run: '40:00', stations: '30:00', rox: '6:00' });
  const hyrox = { kind: 'hyrox', name: 'Hyrox', count: 3, typeClass: 'fit-type--hyrox', blurb: '3 races.', ticks: [{ label: '15′', left: 20 }],
    lanes: [lane('Hyrox London Olympia', '1:23:47', 93), lane('Hyrox Rome', '1:12:34', 80, 'Doubles'), lane('Hyrox Birmingham', '1:29:42', 99)],
    stations: Array.from({ length: 8 }, (_, i) => ({ label: `S${i}`, time: '3:49', where: 'Birmingham' })) };
  const parkrun = { kind: 'parkrun', name: 'parkrun', count: 32, typeClass: 'fit-type--run', blurb: '32 Saturdays.', best: '22:10', bestWhen: 'Newark · 4 Apr', avg: '24:15',
    courses: [{ name: 'Newark', n: 27 }], dots: [{ left: 0, bottom: 40, best: false, pb: false, off: false }, { left: 50, bottom: 100, best: true, pb: true, off: false }] };
  const club = { kind: 'club', name: 'Bingham Sunday Running Club', count: 26, typeClass: 'fit-type--run', blurb: '26 Sundays.',
    weeks: [{ on: true, i: 0 }, { on: false, i: 1 }], stats: [{ label: 'together', value: '88 km' }] };
  const streak = { kind: 'streak', name: '100 Press Ups', count: 30, typeClass: 'fit-type--strength', blurb: 'Every day of September.', streak: { len: 30, whole: true, label: '30 / 30' },
    months: [{ label: 'September', lead: [{}], cells: [{ d: 1, done: true, i: 1 }, { d: 2, done: false, i: 2 }] }] };
  const race = { kind: 'run', name: 'Rasselbock Run', count: 4, typeClass: 'fit-type--run', blurb: '4 editions.', editions: [{ edition: 'Winter', time: '5:59:35' }] };
  const review = { year: 2026, nextYear: 2027, series: [hyrox, parkrun, race, streak, club] };

  test('after race day and before the PBs, as on the page', () => {
    const ids = yearDeckModel({ ...review, races: { tickets: [{ title: 'x' }] }, pbs: { total: 3, featured: [] } }).cards.map((c) => c.id);
    assert.deepEqual(ids.slice(ids.indexOf('races'), ids.indexOf('pbs') + 1), ['races', 'hyrox', 'regulars', 'pbs']);
  });

  test('hyrox: every race a lane of runs and stations, the fastest marked, the best at each station', () => {
    const h = yearDeckModel(review).cards.find((c) => c.id === 'hyrox');
    assert.equal(h.label, 'Hyrox');
    assert.equal(h.count, 3);
    // fastest per division: a doubles time is not a solo one
    assert.deepEqual(h.lanes.map((l) => l.fastest), ['FASTEST SOLO', 'FASTEST DOUBLES', '']);
    assert.deepEqual(h.lanes[0].segs, [{ isRun: true, left: 0, w: 5 }, { isRun: false, left: 6, w: 5 }]);
    assert.equal(h.lanes[0].width, 93);
    assert.equal(h.stations.length, 8);
    assert.deepEqual(h.best, [{ division: 'Solo', title: 'Hyrox London Olympia', time: '1:23:47' }, { division: 'Doubles', title: 'Hyrox Rome', time: '1:12:34' }]);
  });
  test('hyrox: all in one division, the sticker just says fastest', () => {
    const solo = { ...hyrox, lanes: [lane('A', '1:30:00', 99), lane('B', '1:20:00', 90)] };
    const h = yearDeckModel({ ...review, series: [solo] }).cards.find((c) => c.id === 'hyrox');
    assert.deepEqual(h.lanes.map((l) => l.fastest), ['', 'FASTEST']);
  });

  test('the regulars: parkrun, the club, the streak and the repeat races, in that order', () => {
    const r = yearDeckModel(review).cards.find((c) => c.id === 'regulars');
    assert.equal(r.label, 'The regulars');
    assert.equal(r.parkrun.count, 32);
    assert.equal(r.parkrun.best, '22:10');
    assert.deepEqual(r.parkrun.dots[1], { left: 50, bottom: 100, best: true, pb: true, off: false });
    assert.equal(r.club.name, 'Bingham Sunday Running Club');
    assert.deepEqual(r.club.weeks, [true, false]);
    assert.equal(r.streak.label, '30 / 30');
    assert.deepEqual(r.streak.cells, [{ d: 1, done: true }, { d: 2, done: false }]);
    assert.equal(r.streak.lead, 1);
    assert.deepEqual(r.races, [{ name: 'Rasselbock Run', count: 4 }]);
  });

  test('no series: neither card; only Hyrox: no regulars card; one race at Hyrox: no Hyrox card', () => {
    assert.ok(!yearDeckModel({ ...review, series: [] }).cards.some((c) => ['hyrox', 'regulars'].includes(c.id)));
    const only = yearDeckModel({ ...review, series: [hyrox] }).cards.map((c) => c.id);
    assert.ok(only.includes('hyrox') && !only.includes('regulars'));
    const one = yearDeckModel({ ...review, series: [{ ...hyrox, count: 1, lanes: hyrox.lanes.slice(0, 1) }, parkrun] }).cards.map((c) => c.id);
    assert.ok(!one.includes('hyrox') && one.includes('regulars'));
  });
});

describe('on last year in the reel', () => {
  const vs = { year: 2025, items: [
    { tag: 'run', metric: 'km', big: '+329 km', what: 'more running', detail: '334 km → 663 km', n: 329, typeClass: 'fit-type--run', score: 3 },
    { tag: '', metric: 'hours', big: '3.5×', what: 'as much time training', detail: '123 h → 442 h', n: 3.5, typeClass: '', score: 4 },
  ] };
  test('right after the numbers: the gains with their inks, the year they beat', () => {
    const d = yearDeckModel({ year: 2026, nextYear: 2027, numbers: [{ key: 'sessions', value: 5, display: '5', label: 'sessions' }], vs });
    const ids = d.cards.map((c) => c.id);
    assert.equal(ids[ids.indexOf('numbers') + 1], 'vs');
    const c = d.cards.find((x) => x.id === 'vs');
    assert.equal(c.label, 'On last year');
    assert.equal(c.year, 2025);
    assert.deepEqual(c.items[0], { big: '+329 km', what: 'more running', detail: '334 km → 663 km', ink: inkOf('fit-type--run') });
    assert.equal(c.items[1].ink, '');
  });
  test('nothing to compare with: no scene', () => {
    assert.ok(!yearDeckModel({ year: 2026, nextYear: 2027, vs: null }).cards.some((c) => c.id === 'vs'));
  });
});
