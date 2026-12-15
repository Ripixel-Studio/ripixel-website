#!/usr/bin/env node
// @ts-check
/**
 * Preview the year reel without a site build.
 *
 *   node scripts/reel-preview.mjs <deck.json> [--scenes a,b] [--cut reel|story|both] [--stills] [--out DIR]
 *   node scripts/reel-preview.mjs --year 2026 [...]     build the deck from the cached data
 *                                                       (.cache/fitness; FITNESS_PREVIEW_ROUNDUPS
 *                                                       is set for that year)
 *
 * deck.json is what renderYearDeck writes beside its cache (.cache/og/roundup/<key>/deck.json).
 * Writes <out>/reel.mp4 and/or <out>/story-<n>.mp4, and with --stills the cards.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { ensureChrome, bundleReel } from '../tasks/fitness-year-reel.mjs';

const args = process.argv.slice(2);
const opt = (/** @type {string} */ name, /** @type {string} */ dflt = '') => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : dflt; };
const has = (/** @type {string} */ name) => args.includes(`--${name}`);
const out = path.resolve(opt('out', 'reel-preview'));
const scenes = opt('scenes') ? opt('scenes').split(',') : undefined;
const cuts = opt('cut', 'both') === 'both' ? ['reel', 'story'] : [opt('cut')];

async function deckFromCache(/** @type {string} */ year) {
  process.env.FITNESS_PREVIEW_ROUNDUPS = `year-${year}`;
  const { loadFitnessData } = await import('../tasks/fitness-fetch.mjs');
  const { yearReviewsFor, yearDeckModel } = await import('../tasks/fitness-year-share.mjs');
  const data = await loadFitnessData({ env: { ...process.env, FITNESS_DATA_SOURCE: 'cache' } });
  const g = { fitnessIndex: data.index, fitnessActivities: data.activities, fitnessRoundups: data.roundups, fitnessEvents: data.events, lifePeriods: data.lifePeriods, lifeIndex: data.lifeIndex };
  const key = `year-${year}`;
  // A year FitGlue has not written yet: a bare file with its dates, as the preview fetch makes.
  const file = data.roundups.find((/** @type {any} */ f) => f.key === key)
    || { key, roundup: { periodType: 'ROUNDUP_PERIOD_TYPE_YEAR', periodKey: key, periodStart: `${year}-01-01T00:00:00Z`, periodEnd: `${Number(year) + 1}-01-01T00:00:00Z`, prsAchieved: [], dayEntries: [] } };
  if (!g.lifePeriods?.[key]) {
    try { g.lifePeriods = { ...g.lifePeriods, [key]: JSON.parse(await fs.readFile(`.cache/fitness/life/period/${key}.json`, 'utf8')) }; } catch { /* none */ }
  }
  const review = yearReviewsFor(g, [file]).get(file.key);
  return yearDeckModel(review, { url: `/life/roundup/year-${year}` });
}

const deck = opt('year') ? await deckFromCache(opt('year')) : JSON.parse(await fs.readFile(args[0], 'utf8'));
await fs.mkdir(out, { recursive: true });
await fs.writeFile(path.join(out, 'deck.json'), JSON.stringify(deck));
const chrome = await ensureChrome(console);
const serveUrl = await bundleReel();
const { selectComposition, renderMedia, renderStill } = await import('@remotion/renderer');
for (const cut of cuts) {
  const inputProps = { deck, cut, scenes };
  const comp = await selectComposition({ serveUrl, id: 'Reel', inputProps, browserExecutable: chrome, logLevel: 'error' });
  const file = path.join(out, `${cut}.mp4`);
  await renderMedia({ serveUrl, composition: comp, inputProps: comp.props, codec: 'h264', crf: 18, pixelFormat: 'yuv420p', enforceAudioTrack: true, outputLocation: file, browserExecutable: chrome, logLevel: 'error' });
  console.log(`${file}  ${(comp.durationInFrames / 30).toFixed(1)} s  scenes: ${comp.props.slots.map((/** @type {any} */ s) => s.id).join(', ')}`);
  if (has('stills')) {
    for (const s of comp.props.slots) {
      const p = path.join(out, `${cut}-${String(s.n).padStart(2, '0')}-${s.id}.png`);
      await renderStill({ serveUrl, composition: comp, inputProps: comp.props, frame: s.from + s.hold, output: p, browserExecutable: chrome, logLevel: 'error' });
    }
  }
}
