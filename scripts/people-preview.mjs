#!/usr/bin/env node
// @ts-check
/**
 * Preview the people reels and the carousel without a site build, from the cached data.
 *
 *   node scripts/people-preview.mjs --year 2026 [--only dean,bsrc,top] [--stills] [--posts] [--out DIR]
 *
 * --stills  a frame or three from every scene of each group (fast), no video
 * --posts   the carousel only
 * (neither: the reels and the carousel, as the build makes them)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { BEAT } from '../reel/timeline.mjs';
import { PEOPLE_BEATS } from '../reel/people/layout.mjs';
import { ensureChrome, bundleReel, renderPeopleSlide } from '../tasks/fitness-year-reel.mjs';
import { curationFor, peopleModel, photoFaces, preparePeople, renderPeople } from '../tasks/fitness-year-people.mjs';

const args = process.argv.slice(2);
const opt = (/** @type {string} */ n, /** @type {string} */ d = '') => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const year = Number(opt('year', String(new Date().getFullYear())));
const out = path.resolve(opt('out', 'people-preview'));
const only = opt('only') ? opt('only').split(',') : undefined;
const entries = JSON.parse(await fs.readFile('.cache/fitness/index.json', 'utf8')).activities;
await fs.mkdir(out, { recursive: true });
const logger = { info: console.log, warn: console.warn, debug() {}, error: console.error };

if (args.includes('--stills') || args.includes('--posts')) {
  const curated = args.includes('--auto') ? {} : await curationFor(year);
  const urls = entries.filter((/** @type {any} */ e) => e.startTime.startsWith(`${year}-`)).flatMap((/** @type {any} */ e) => e.photoUrls || []);
  const faces = await photoFaces([...urls, ...(curated.club?.sundays || []).map((/** @type {any} */ d) => d.photo).filter(Boolean)], { cacheDir: '.cache/og', logger });
  const dir = '.cache/og/people-photos';
  const model = await preparePeople(peopleModel(entries, year, { faces, curated }), faces, dir, { cacheDir: '.cache/og', logger });
  console.log(model.decks.map((/** @type {any} */ d) => `${d.id}: ${d.count} ${d.unit}, ${d.scenes.map((/** @type {any} */ s) => s.id).join(' ')}`).join('\n'));
  const chrome = await ensureChrome(logger);
  const serveUrl = await bundleReel();
  await fs.cp(dir, path.join(serveUrl, 'public/people'), { recursive: true });
  const decks = model.decks.filter((/** @type {any} */ d) => !only || only.includes(d.id));
  if (args.includes('--posts')) {
    const posts = [model.top, ...model.decks.map((/** @type {any} */ d) => ({ ...d, ...d.post, scenes: undefined }))];
    await Promise.all(posts.map((p, i) => renderPeopleSlide({ slide: { ...p, n: i + 1 }, output: path.join(out, `post-${i + 1}.jpg`), chrome, serveUrl })));
  } else {
    const { selectComposition, renderStill } = await import('@remotion/renderer');
    await Promise.all(decks.map(async (/** @type {any} */ deck) => {
      const composition = await selectComposition({ serveUrl, id: 'People', inputProps: { deck }, browserExecutable: chrome, logLevel: 'error' });
      let from = 0;
      for (const [i, s] of deck.scenes.entries()) {
        const n = PEOPLE_BEATS[s.id] * BEAT;
        for (const [k, at] of (s.id === 'cover' ? [0, 0.35] : [0.22, 0.55, 0.88]).entries()) await renderStill({ serveUrl, composition, inputProps: { deck }, frame: from + Math.floor(n * at), scale: 0.4, output: path.join(out, `${deck.id}-${String(i + 1).padStart(2, '0')}-${s.id}-${k}.jpg`), imageFormat: 'jpeg', browserExecutable: chrome, logLevel: 'error' });
        from += n;
      }
    }));
  }
} else {
  const r = await renderPeople(entries, { key: `year-${year}`, outDir: out, logger, only });
  console.log(JSON.stringify(r, null, 1));
}
