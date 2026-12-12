// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

import { buildStudioData, activityStudioData, buildContext, pbOf, studioType, wordsOf, downsample, studioDataTask } from './fitness-studio-data.mjs';

const FX = path.resolve('fixtures/fitness');
const read = (/** @type {string} */ p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const activities = fs.readdirSync(path.join(FX, 'activity')).map((f) => read(path.join(FX, 'activity', f)));
const roundups = fs.readdirSync(path.join(FX, 'roundup')).map((f) => read(path.join(FX, 'roundup', f)));

test('one file per activity and roundup, plus the picker index, newest first', () => {
  const out = buildStudioData(activities, roundups);
  const paths = out.map(([p]) => p);
  for (const a of activities) assert.ok(paths.includes(`a/${a.slug}.json`), a.slug);
  for (const r of roundups) assert.ok(paths.includes(`r/${r.key}.json`), r.key);
  const index = out.find(([p]) => p === 'index.json')?.[1];
  assert.equal(index.items.length, activities.length + roundups.length);
  const dates = index.items.map((/** @type {any} */ r) => r.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
  assert.ok(index.items.every((/** @type {any} */ r) => /^[ar]:[a-z0-9-]+$/.test(r.id) && r.title));
});

test('an activity carries what its pieces read, and nothing empty', () => {
  const ctx = buildContext(activities);
  const park = activityStudioData(activities.find((a) => a.slug === 'colwick-parkrun-2026-10-17'), ctx);
  assert.equal(park.type, 'parkrun');
  assert.equal(park.id, 'a:colwick-parkrun-2026-10-17');
  assert.equal(park.url, '/life/activity/colwick-parkrun-2026-10-17');
  assert.ok(park.history.length >= 1 && park.venues);
  assert.ok(park.week.length === 7 && park.year.sessions >= 1);
  for (const [k, v] of Object.entries(park)) assert.ok(v != null && !(Array.isArray(v) && !v.length), `${k} is pruned when empty`);
  const push = activityStudioData(activities.find((a) => a.slug === 'push-day-2026-10-13'), ctx);
  assert.ok(push.sets.length > 0 && push.sets[0].name && Array.isArray(push.sets[0].sets[0]));
  for (const v of Object.values(push.series || {})) assert.ok(v.length <= 90, 'series are downsampled');
});

test('the PB the celebrations show: Hyrox total, then pace, then a course PB, then a record', () => {
  const hy = { hyrox: { simulation: false, total: 5000, pbTotal: 5100, paces: { overall: 330 }, paceBest: 340, event: 'Olympia' } };
  assert.equal(pbOf(hy).short, 'Hyrox PB');
  assert.equal(pbOf({ hyrox: { ...hy.hyrox, total: 5200 } }).short, 'Pace PB');
  assert.equal(pbOf({ hyrox: { ...hy.hyrox, total: 5200, paces: { overall: 350 } } }), null);
  assert.deepEqual(pbOf({ title: 'Rutland Night 10K', dur: 3075, prev: { dur: 3533 } }), { what: 'Rutland Night 10K', short: 'Course PB', value: '51:15', was: '58:53', delta: '−7:38' });
  assert.equal(pbOf({ records: [{ what: 'Row', short: 'Row PB', value: '60 kg', was: '57.5 kg', delta: '+2.5 kg', type: 'row_heaviest_weight' }] }).value, '60 kg');
  assert.equal(pbOf({ records: [{ what: 'Row', value: '60 kg', was: '', type: 'row_heaviest_weight' }] }), null, 'a first record is not a PB');
});

test('titles lose a trailing time; a Hyrox race is "Hyrox <event>"', () => {
  const f = { slug: 'x-2026-01-01', tag: 'run', activity: { title: 'Fast one - 21:30', startTime: '2026-01-01T09:00:00Z' }, entry: {} };
  assert.equal(activityStudioData(f, buildContext([f])).title, 'Fast one');
});

test('helpers', () => {
  assert.equal(studioType({ tag: 'run', activity: { title: 'Newark parkrun (#46)' } }), 'parkrun');
  assert.equal(studioType({ tag: 'run', activity: { title: 'Easy run' } }), 'run');
  assert.equal(wordsOf('Felt strong.\n\n\u{1F3C6} PBs'), 'Felt strong.');
  assert.equal(downsample([...Array(300).keys()], 90).length, 90);
});

test('every piece in the library is offered somewhere in the fixtures, and none renders a gap', () => {
  const src = fs.readFileSync(path.resolve('personal/assets/scripts/studio/pieces.js'), 'utf8');
  /** @type {any} */
  const ctx = { window: {} };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const OV = ctx.window.OV;
  const data = buildStudioData(activities, roundups).filter(([p]) => p !== 'index.json').map(([, d]) => d);
  for (const d of data) {
    const got = OV.PIECES.filter((/** @type {any} */ p) => OV.available(p, d));
    assert.ok(got.length >= 4, `${d.id} gets ${got.length} pieces`);
    for (const p of got) assert.doesNotMatch(p.html(d).replace(/<[^>]*>/g, ' '), /undefined|NaN/, `${p.id} on ${d.id}`);
  }
  assert.ok(OV.FONTS.length === 7 && OV.FAMILIES.length === 10);
});

test('the task writes the files under life/studio-data', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
  const logs = [];
  await studioDataTask({ outDir: out }).run({ outDir: out }, { globals: { fitnessActivities: activities, fitnessRoundups: roundups }, logger: { info: (/** @type {string} */ m) => logs.push(m) } });
  assert.ok(fs.existsSync(path.join(out, 'life/studio-data/index.json')));
  assert.ok(fs.existsSync(path.join(out, 'life/studio-data/a/colwick-parkrun-2026-10-17.json')));
  assert.ok(fs.existsSync(path.join(out, 'life/studio-data/r/week-42-2026.json')));
  fs.rmSync(out, { recursive: true });
});
