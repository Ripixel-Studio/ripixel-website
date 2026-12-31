// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { assessGroups, callouts, focusOf, groupOf, GROUPS, kindsOf, mainFaces, peopleModel, pickPeoplePhotos, renderPeople, seriesKey } from './fitness-year-people.mjs';
import { fitSize, frame, PEOPLE_BEATS, wallGrid } from '../reel/people/layout.mjs';

const face = (/** @type {number} */ x, h = 0.1) => [x, 0.3, h * 0.8, h];
/** A year of one thing: `n` sessions, a photo each. */
const series = (/** @type {string} */ title, /** @type {string} */ tag, /** @type {number} */ n, o = {}) => Array.from({ length: n }, (_, i) => ({
  slug: `${title}-${i}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title, tag, isRace: false, durationSeconds: 3600, distanceMeters: 5000, totalWeightKg: 0,
  startTime: `2027-${String((i % 12) + 1).padStart(2, '0')}-1${i % 10}T09:00:00Z`, photoUrls: [`https://photos.example/${encodeURIComponent(title)}-${i}.jpg`], ...o,
}));
const facesFor = (/** @type {any[]} */ entries, n = 3) => Object.fromEntries(entries.flatMap((e) => e.photoUrls.map((/** @type {string} */ u) => [u, { w: 800, h: 600, faces: Array.from({ length: n }, (_, i) => face(0.2 + i * 0.2)) }])));

test('sessions go to their group', () => {
  const g = (/** @type {any} */ e) => groupOf({ isRace: false, tag: '', ...e });
  assert.equal(g({ title: 'Newark parkrun (#16)', tag: 'run', isRace: true }), 'parkrun');
  assert.equal(g({ title: 'Bingham Sunday Running Club #26', tag: 'run' }), 'bsrc');
  assert.equal(g({ title: 'PT - Lower', tag: 'strength' }), 'dean');
  assert.equal(g({ title: 'Bingham Bootcamp', tag: 'hiit' }), 'dean');
  assert.equal(g({ title: 'Hybrid Class', tag: 'hybrid' }), 'code');
  assert.equal(g({ title: 'Stilton Stumble', tag: 'run' }), 'race');
  assert.equal(g({ title: 'Hyrox Simulation', tag: 'hybrid' }), '');
  assert.equal(groupOf({ slug: 'x', title: 'Hyrox Class', tag: 'hybrid' }, { move: { dean: ['x'] } }), 'dean');
});

test('a group earns a reel with sessions and photos of other people; a new regular thing earns its own', () => {
  const parkrun = series('Newark parkrun', 'run', 14);
  const climb = series('Tuesday Climbing Class', 'climb', 15);
  const alone = series('Hotpod Yoga', 'yoga', 20);
  const few = series('PT', 'strength', 4);
  const all = [...parkrun, ...climb, ...alone, ...few];
  const faces = { ...facesFor(parkrun), ...facesFor(climb), ...facesFor(alone, 1), ...facesFor(few) };
  const got = assessGroups(all, 2027, { faces });
  assert.deepEqual(got.map((g) => g.id), ['parkrun', 'tuesday-climbing']);
  assert.equal(got[1].name, 'Tuesday Climbing');
  assert.deepEqual(assessGroups(all, 2026, { faces }), []);
  const m = peopleModel(all, 2027, { faces });
  assert.equal(m.decks.length, 2);
  assert.ok(m.decks[0].scenes.length >= 4, 'an uncurated year still has a whole reel');
  assert.equal(m.decks[0].scenes[0].id, 'cover');
  assert.equal(m.decks[0].scenes.at(-1).id, 'thanks');
  assert.equal(m.top?.groups.length, 2);
});

test('every group has its own running order, and every scene has a length', () => {
  const orders = GROUPS.map((g) => g.show.join());
  assert.equal(new Set(orders).size, orders.length);
  for (const id of GROUPS.flatMap((g) => g.show)) assert.ok(PEOPLE_BEATS[id], id);
  // one Reel, one Story: under a minute with every scene in
  for (const g of GROUPS) assert.ok(g.show.reduce((t, id) => t + PEOPLE_BEATS[id], 0) * 0.5 < 58, g.id);
});

test('photos: other people in them, one a session before seconds', () => {
  const p = (/** @type {string} */ slug, /** @type {number} */ n) => ({ url: `${slug}${n}`, slug, date: '2027-01-01', n });
  assert.deepEqual(pickPeoplePhotos([p('a', 9), p('a', 8), p('b', 2), p('c', 1)], 9).map((x) => x.url), ['a9', 'b2', 'a8']);
});

test('strangers in the background do not count, and a photo with nobody has a middle', () => {
  assert.equal(mainFaces([face(0.1, 0.2), face(0.5, 0.18), face(0.9, 0.02)]).length, 2);
  assert.deepEqual(focusOf({ faces: [[0.2, 0.3, 0.1, 0.1], [0.6, 0.2, 0.1, 0.1]] }), [0.2, 0.2, 0.5, 0.2]);
  assert.equal(focusOf(null).length, 4);
});

test('call-outs, kinds and series keys', () => {
  const s = series('PT', 'strength', 3, { totalWeightKg: 2000 });
  assert.deepEqual(callouts({ id: 'dean', unit: 'sessions', sessions: s }, {}).map((x) => `${x.n}${x.unit}`), ['3', '3h', '6t']);
  assert.deepEqual(kindsOf([{ title: 'Hyrox Class' }, { title: 'Hybrid Spin' }, { title: 'Hyrox Class' }]), [{ label: 'Hyrox', count: 2 }, { label: 'Spin', count: 1 }]);
  assert.equal(seriesKey('Hotpod Yoga Class (#3)'), 'hotpod yoga');
});

test('a framed photo always covers its box and keeps the people in it', () => {
  for (const [w, h] of [[1600, 1200], [1200, 1600]]) for (const f of [[0.05, 0.3, 0.1, 0.1], [0.4, 0.3, 0.1, 0.1], [0.1, 0.3, 0.8, 0.1]]) {
    const at = frame({ w, h, f }, 500, 400);
    assert.ok(at.left <= 0.01 && at.top <= 0.01 && at.left + at.width >= 499.9 && at.top + at.height >= 399.9);
    const mid = at.left + (f[0] + f[2] / 2) * at.width;
    assert.ok(mid > 0 && mid < 500);
  }
});

test('type fits', () => {
  assert.ok(fitSize('Bingham Sunday Running Club', 870, 210, 2) < fitSize('parkrun', 870, 210, 1));
  assert.ok('My people of 2026'.length * 0.47 * fitSize('My people of 2026', 984, 150) <= 984);
  const g = wallGrid(23, 1080, 1920);
  assert.ok(g.cols * g.rows >= 20);
});

test('each reel and slide is drawn once, and again only when it changes', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'people-'));
  try {
    const jpg = await sharp({ create: { width: 80, height: 60, channels: 3, background: '#888' } }).jpeg().toBuffer();
    const fetchImpl = /** @type {any} */ (async () => new Response(new Uint8Array(jpg)));
    const entries = [...series('Newark parkrun', 'run', 14), ...series('PT', 'strength', 14)];
    const drawn = /** @type {string[]} */ ([]);
    const render = {
      group: async (/** @type {any} */ o) => { drawn.push(o.deck.id); await fs.writeFile(o.video, 'v'); await fs.writeFile(o.poster, 'p'); return { seconds: 31.5 }; },
      slide: async (/** @type {any} */ o) => { drawn.push(`post-${o.slide.id}`); await fs.writeFile(o.output, 's'); return {}; },
    };
    const go = (/** @type {any[]} */ list) => renderPeople(list, { key: 'year-2027', outDir: path.join(tmp, 'out'), cacheDir: path.join(tmp, 'cache'), curated: {}, faces: facesFor(list), fetchImpl, chrome: 'x', serveUrl: tmp, render });
    const first = await go(entries);
    assert.deepEqual(first.reels.map((r) => [r.id, r.seconds, r.url]), [['dean', 32, '/life/share/roundup/year-2027/people-dean.mp4'], ['parkrun', 32, '/life/share/roundup/year-2027/people-parkrun.mp4']]);
    assert.deepEqual(first.slides.map((s) => s.id), ['top', 'dean', 'parkrun']);
    assert.equal(first.rendered, 5);
    await fs.access(path.join(tmp, 'out/roundup/year-2027/people-dean.mp4'));
    drawn.length = 0;
    assert.equal((await go(entries)).cached, 5);
    assert.deepEqual(drawn, []);
    await go([...entries, ...series('PT', 'strength', 1, { slug: 'pt-extra', photoUrls: [] })]);
    assert.deepEqual(drawn.sort(), ['dean', 'post-dean', 'post-top']);
    assert.deepEqual(await renderPeople(entries, { key: 'year-2025', curated: {}, faces: {} }), { reels: [], slides: [], rendered: 0, cached: 0 });
  } finally { await fs.rm(tmp, { recursive: true, force: true }); }
});

test('the 2026 curation names only photos and quotes in the shape the model reads', async () => {
  const c = JSON.parse(await fs.readFile(new URL('./year-people/2026.json', import.meta.url), 'utf8'));
  const refs = Object.values(c.groups).flatMap((/** @type {any} */ g) => [g.cover, ...g.photos, ...(g.post || []), g.quote?.photo, g.pan?.photo]).filter(Boolean);
  for (const r of refs) assert.match(r, /^https:|^[a-z0-9-]+#\d+(@[\d.]+(,[\d.]+){3})?$/);
  for (const id of Object.keys(c.groups)) assert.ok(GROUPS.some((g) => g.id === id), id);
});

test('the share block stays clear of data-type, which the site types out letter by letter', async () => {
  const html = await fs.readFile(new URL('../personal/partials/yr-people.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /data-type=/);
});
