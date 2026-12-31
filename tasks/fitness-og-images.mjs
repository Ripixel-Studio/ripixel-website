// @ts-check
/**
 * OG images (S2.5 → F5.4): the 1200×630 card every /life activity, race weekend and
 * roundup page carries as its og:image. The content is tasks/fitness-og-models.mjs, the
 * drawing scripts/fitness-og-cards.mjs; this task picks the background, renders with sharp,
 * caches, and hands the view tasks the URLs. It also renders the year in review's story
 * deck and video (tasks/fitness-year-share.mjs), which shares the photo cache.
 *
 * Background: his photo when there is one (with a scrim), else the activity family's
 * ink; a race weekend leads with a collage of its races' photos. When a photo cannot be
 * fetched the next one is tried (a race weekend or a race has up to three), then the ink
 * card, so a page always has its OG image. Nothing renders in the browser.
 *
 * Files: public/personal/life/share/<kind>/<id>/landscape-<background>.(jpg|png) — a
 * photo card is JPEG, an ink card a palette PNG; <background> is collage, photo-N or ink.
 * Each is cached in .cache/og/ under the same path, keyed by a hash of its SVG, its
 * background URLs and RENDER_VERSION, so a rebuild only rasterises what changed (and the
 * deploy uploads only what changed). Photos are fetched once into .cache/og/photos/ (a
 * photo never changes under its URL). A card that fails to render is logged and left
 * out — the page falls back to its section card; the build never fails here.
 *
 * Globals returned (the view tasks run after this one):
 *   fitnessOgImages    { activity, event, roundup: { [id]: absolute OG image URL } }
 *   fitnessYearDecks   { [year key]: YearDeck } — the year in review's story cards and
 *                      video (tasks/fitness-year-share.mjs; personal/partials/yr-share.html)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

import { getSharp } from '../scripts/generate-og-images.mjs';
import { buildOgSVG, OG, PAPER, INK } from '../scripts/fitness-og-cards.mjs';
import { buildHyroxHistory } from './fitness-hyrox.mjs';
import { parsePeriodKey, resolveNeighbours } from './fitness-roundup-views.mjs';
import { activityOgModel, eventOgModel, roundupOgModel, parkrunHistory } from './fitness-og-models.mjs';
import { yearReviewsFor, withYearReview, renderYearDeck } from './fitness-year-share.mjs';

export const DEFAULT_OUT_DIR = 'public/personal/life/share';
export const DEFAULT_CACHE_DIR = '.cache/og';
export const DEFAULT_URL_BASE = '/life/share';
export const DEFAULT_CONCURRENCY = 6;
/** Bump when the drawing changes in a way the SVG hash would not see (compositing, encoders). */
export const RENDER_VERSION = 'lh4.1';
const PHOTO_TIMEOUT_MS = 20_000;
const GUTTER = 8;

/** Same shape the view tasks accept; ids become directory names. */
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;

const silentLogger = { info() {}, warn() {}, error() {}, debug() {} };
/** @param {unknown} e */
const errMsg = (e) => (e instanceof Error ? e.message : String(e));
/** @param {string} s */
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');

/**
 * @typedef {{ id: string, mode: 'photo'|'ink', bg: string[] }} Background
 * @typedef {{ model: any, backgrounds: Background[] }} Job
 */

// ---------------------------------------------------------------------------
// Jobs and backgrounds

/**
 * The backgrounds to try for a card, in order: a race weekend's collage, its photos (up
 * to three for a race weekend or a race, else the first), then the ink card, which
 * always renders. The first that renders is the OG image. The ids are part of the file
 * name and the cache hash, so they must not change.
 * @param {any} model
 * @returns {Background[]}
 */
export function backgroundsFor(model) {
  const photos = Array.isArray(model.photos) ? model.photos : [];
  /** @type {Background[]} */
  const out = [];
  if (model.kind === 'event' && Array.isArray(model.collage) && model.collage.length >= 2) {
    out.push({ id: 'collage', mode: 'photo', bg: model.collage.slice(0, 4) });
  }
  const many = model.kind === 'event' || model.template === 'race';
  photos.slice(0, many ? 3 : 1).forEach((u, i) => out.push({ id: `photo-${i + 1}`, mode: 'photo', bg: [u] }));
  out.push({ id: 'ink', mode: 'ink', bg: [] });
  return out;
}

/**
 * Every OG card job for the data: activities, race weekends, roundups.
 * A year roundup with a review in `yearReviews` takes the review's numbers (withYearReview):
 * FitGlue's year file is empty until the year ends.
 * @param {{ activities?: any[], roundups?: any[], lifePeriods?: Record<string, any>, index?: any, photoDims?: any, logger?: any, yearReviews?: Map<string, any> }} opts
 * @returns {Job[]}
 */
export function ogJobs(opts) {
  const logger = opts.logger || silentLogger;
  const activities = opts.activities || [];
  const index = opts.index || {};
  const hyrox = buildHyroxHistory(activities);
  const parkruns = parkrunHistory(activities);
  /** @type {any[]} */
  const models = [];
  for (const file of activities) {
    try {
      const m = activityOgModel(file, index, { hyrox, parkruns, photoDims: opts.photoDims });
      if (m && SAFE_ID.test(m.id)) models.push(m);
    } catch (e) {
      logger.warn(`OG card skipped for activity ${JSON.stringify(file?.slug)}: ${errMsg(e)}`);
    }
  }
  for (const event of hyrox.events) {
    try {
      if (SAFE_ID.test(event.slug)) models.push(eventOgModel(event, hyrox, index, { photoDims: opts.photoDims }));
    } catch (e) {
      logger.warn(`OG card skipped for event ${JSON.stringify(event?.slug)}: ${errMsg(e)}`);
    }
  }
  const roundups = (opts.roundups || []).filter((f) => f && parsePeriodKey(f.key));
  const ctx = {
    byKey: new Map(roundups.map((f) => [f.key, f])),
    neighbours: resolveNeighbours(roundups),
    activitySlugs: new Set((index.activities || []).map((/** @type {any} */ a) => a?.slug).filter(Boolean)),
    showPhotoGallery: !!index.profile?.showPhotoGallery,
    lifePeriods: opts.lifePeriods || {},
  };
  for (const file of roundups) {
    try {
      const model = roundupOgModel(file, ctx);
      const review = opts.yearReviews?.get(file.key);
      models.push(review ? withYearReview(model, review) : model);
    } catch (e) {
      logger.warn(`OG card skipped for roundup ${JSON.stringify(file?.key)}: ${errMsg(e)}`);
    }
  }
  return models.map((model) => ({ model, backgrounds: backgroundsFor(model) }));
}

// ---------------------------------------------------------------------------
// Photos and compositing

/** @param {string} p */
async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

/** @type {Map<string, Promise<Buffer>>} */
const photoLoads = new Map();

/**
 * A photo's bytes, from .cache/og/photos or the network (then cached).
 * @param {string} url @param {string} dir @param {{ fetchImpl?: typeof fetch, offline?: boolean }} [o]
 */
export function loadPhoto(url, dir, o = {}) {
  const key = `${dir}|${url}`;
  let p = photoLoads.get(key);
  if (!p) {
    p = (async () => {
      const file = path.join(dir, `${sha(url)}.img`);
      try { return await fs.readFile(file); } catch { /* not cached */ }
      if (o.offline) throw new Error('photo not cached (offline)');
      if (!/^https:\/\//.test(url)) throw new Error('not an https photo');
      const res = await (o.fetchImpl || fetch)(url, { signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`photo HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(file, buf);
      return buf;
    })();
    photoLoads.set(key, p);
    p.catch(() => photoLoads.delete(key));
  }
  return p;
}

/**
 * The photo ground for one card: each photo cover-cropped into a column (faces kept
 * high: the crop sits 30% down), paper gutters between columns.
 * @param {Buffer[]} photos @param {number} w @param {number} h
 * @returns {Promise<Buffer>} a lossless PNG, w×h
 */
export async function photoGround(photos, w, h) {
  const sharp = await getSharp();
  const n = Math.max(1, photos.length);
  const tileW = Math.floor((w - GUTTER * (n - 1)) / n);
  const tiles = await Promise.all(photos.map(async (buf, i) => {
    const img = sharp(buf).rotate();
    const meta = await img.metadata();
    const swap = (meta.orientation || 1) >= 5;
    const iw = (swap ? meta.height : meta.width) || tileW;
    const ih = (swap ? meta.width : meta.height) || h;
    const scale = Math.max(tileW / iw, h / ih);
    const rw = Math.max(tileW, Math.ceil(iw * scale));
    const rh = Math.max(h, Math.ceil(ih * scale));
    const input = await sharp(buf).rotate().resize(rw, rh, { fit: 'fill' })
      .extract({ left: Math.floor((rw - tileW) / 2), top: Math.floor((rh - h) * 0.3), width: tileW, height: h })
      .modulate({ saturation: 0.92 })
      .toBuffer();
    return { input, left: i === n - 1 ? w - tileW : i * (tileW + GUTTER), top: 0 };
  }));
  return sharp({ create: { width: w, height: h, channels: 3, background: n > 1 ? PAPER : INK } })
    .composite(tiles).png({ compressionLevel: 0 }).toBuffer();
}

/**
 * Rasterise one card. Photo cards: the ground, then the SVG over it, as JPEG. Ink
 * cards: the SVG alone, as a palette PNG.
 * @param {string} svg @param {Buffer[]|null} photos @param {string} outPath
 */
export async function rasteriseCard(svg, photos, outPath) {
  const sharp = await getSharp();
  const { w, h } = OG;
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  if (photos && photos.length) {
    const ground = await photoGround(photos, w, h);
    await sharp(ground)
      .composite([{ input: Buffer.from(svg) }])
      .jpeg({ quality: 80, mozjpeg: true, chromaSubsampling: '4:2:0' })
      .toFile(outPath);
  } else {
    await sharp(Buffer.from(svg)).resize(w, h).png({ compressionLevel: 9, palette: true, quality: 92 }).toFile(outPath);
  }
}

// ---------------------------------------------------------------------------
// Rendering with a cache

/**
 * Render every OG card into `outDir`, reusing `cacheDir` where nothing changed.
 * @param {{ activities?: any[], roundups?: any[], lifePeriods?: Record<string, any>, index?: any, outDir?: string, cacheDir?: string, urlBase?: string,
 *   siteUrl?: string, fontCacheDir?: string, concurrency?: number, logger?: any, photoDims?: any,
 *   fetchImpl?: typeof fetch, offline?: boolean, only?: (job: Job) => boolean, yearReviews?: Map<string, any> }} opts
 */
export async function renderOgImages(opts = {}) {
  const started = Date.now();
  const outDir = opts.outDir || DEFAULT_OUT_DIR;
  const cacheDir = opts.cacheDir || DEFAULT_CACHE_DIR;
  const photoDir = path.join(cacheDir, 'photos');
  const urlBase = (opts.urlBase || DEFAULT_URL_BASE).replace(/\/+$/, '');
  const siteUrl = (opts.siteUrl || '').replace(/\/+$/, '');
  const concurrency = Math.max(1, opts.concurrency || DEFAULT_CONCURRENCY);
  const logger = opts.logger || silentLogger;
  if (opts.fontCacheDir) await getSharp(opts.fontCacheDir);

  let jobs = ogJobs({ ...opts, logger });
  if (opts.only) jobs = jobs.filter(opts.only);

  /** @type {{ activity: Record<string, string>, event: Record<string, string>, roundup: Record<string, string> }} */
  const urls = { activity: {}, event: {}, roundup: {} };
  /** @type {Record<string, string>} kind:id → the rendered card's hash */
  const hashes = {};
  let rendered = 0, cached = 0, failed = 0, dropped = 0;

  /**
   * Render (or copy from the cache) one background; the card's path relative to outDir,
   * or null when its photo is unavailable or it failed.
   * @param {any} m @param {Background} b
   */
  async function one(m, b) {
    const ext = b.mode === 'photo' ? 'jpg' : 'png';
    const rel = path.posix.join(m.kind, m.id, `landscape-${b.id}.${ext}`);
    const outPath = path.join(outDir, rel);
    const cachePath = path.join(cacheDir, rel);
    try {
      const svg = buildOgSVG(m, b.mode);
      const hash = sha([RENDER_VERSION, 'landscape', b.id, ...b.bg, JSON.stringify(m.life ?? null), svg].join('\n'));
      let hit = false;
      if (await exists(cachePath)) {
        try { hit = (await fs.readFile(`${cachePath}.sha1`, 'utf8')).trim() === hash; } catch { hit = false; }
      }
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      if (hit) {
        await fs.copyFile(cachePath, outPath);
        cached++;
      } else {
        let photos = null;
        if (b.mode === 'photo') {
          try {
            photos = await Promise.all(b.bg.map((u) => loadPhoto(u, photoDir, opts)));
          } catch (e) {
            dropped++;
            logger.debug(`OG card ${rel}: background unavailable (${errMsg(e)}), next one`);
            return null;
          }
        }
        await rasteriseCard(svg, photos, outPath);
        await fs.mkdir(path.dirname(cachePath), { recursive: true });
        await fs.copyFile(outPath, cachePath);
        await fs.writeFile(`${cachePath}.sha1`, hash);
        rendered++;
      }
      hashes[`${m.kind}:${m.id}`] = hash;
      return rel;
    } catch (e) {
      failed++;
      logger.warn(`OG card failed for ${rel}: ${errMsg(e)}`);
      return null;
    }
  }

  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
    while (next < jobs.length) {
      const { model: m, backgrounds } = jobs[next++];
      for (const b of backgrounds) {
        const rel = await one(m, b);
        if (rel) {
          urls[/** @type {'activity'|'event'|'roundup'} */ (m.kind)][m.id] = `${siteUrl}${urlBase}/${rel}`;
          break;
        }
      }
    }
  }));

  return {
    urls, hashes,
    rendered, cached, failed, dropped,
    total: jobs.length, images: rendered + cached,
    ms: Date.now() - started,
  };
}

// ---------------------------------------------------------------------------
// The Skier task

/**
 * @param {{ outDir?: string, cacheDir?: string, urlBase?: string, concurrency?: number }} [config]
 */
export function fitnessOgImagesTask(config = {}) {
  return {
    name: 'fitness-og-images',
    title: 'Render the /life OG images and the year in review deck',
    config,
    run: async (/** @type {any} */ cfg, /** @type {any} */ ctx) => {
      const g = ctx.globals;
      const empty = { fitnessOgImages: { activity: {}, event: {}, roundup: {} } };
      const activities = Array.isArray(g.fitnessActivities) ? g.fitnessActivities : [];
      const roundups = Array.isArray(g.fitnessRoundups) ? g.fitnessRoundups : [];
      if (!activities.length && !roundups.length) {
        ctx.logger.warn('No fitness activities or roundups — no OG images to render');
        return empty;
      }
      // The year in review (tasks/fitness-year-review.mjs), for the year cards' numbers and the story deck.
      /** @type {Map<string, any>} */
      let yearReviews = new Map();
      try {
        yearReviews = yearReviewsFor(g, roundups.filter((f) => /^year-\d{4}$/.test(f?.key || '') && parsePeriodKey(f.key)));
      } catch (e) {
        ctx.logger.warn(`Year reviews unavailable for the OG images: ${errMsg(e)}`);
      }
      const offline = process.env.FITNESS_DATA_SOURCE === 'fixtures' || process.env.FITNESS_SHARE_PHOTOS === 'off';
      /** @type {Record<string, any>} */
      const fitnessYearDecks = {};
      for (const [key, review] of yearReviews) {
        try {
          const d = await renderYearDeck(review, { ...cfg, key, url: `/life/roundup/${key}`, siteUrl: g.siteUrl, offline, logger: ctx.logger });
          // …and the people: a reel per group, and the carousel (tasks/fitness-year-people.mjs)
          const { renderPeople } = await import('./fitness-year-people.mjs');
          const p = await renderPeople(g.fitnessIndex?.activities || [], { ...cfg, key, offline, logger: ctx.logger });
          if (p.reels.length || p.slides.length) {
            d.people = { reels: p.reels, slides: p.slides, tags: [...new Set(p.slides.flatMap((s) => s.tags))] };
            ctx.logger.info(`Year people ${key}: ${p.reels.length} reels, ${p.slides.length} slides (${p.rendered} rendered, ${p.cached} from cache)`);
          } else ctx.logger.info(`Year people ${key}: none`);
          if (d.cards.length || d.people) fitnessYearDecks[key] = d;
          ctx.logger.info(`Year deck ${key}: ${d.cards.length} story cards (${d.rendered} rendered, ${d.cached} from cache)${d.video ? `, a ${d.video.reel.seconds} s reel and ${d.video.story.length} story part${d.video.story.length === 1 ? '' : 's'}` : ', no video'}`);
        } catch (e) {
          ctx.logger.warn(`Year deck ${key} unavailable: ${errMsg(e)}`);
        }
      }
      try {
        const r = await renderOgImages({
          ...cfg,
          activities,
          roundups,
          index: g.fitnessIndex,
          siteUrl: g.siteUrl,
          photoDims: g.fitnessPhotoDims,
          lifePeriods: g.lifePeriods,
          offline,
          yearReviews,
          logger: ctx.logger,
        });
        ctx.logger.info(`OG images: ${r.images} for ${r.total} pages — ${r.rendered} rendered, ${r.cached} from cache, ${r.failed} failed, ${r.dropped} photos unavailable; ${(r.ms / 1000).toFixed(1)} s`);
        return { fitnessOgImages: r.urls, fitnessYearDecks };
      } catch (e) {
        ctx.logger.warn(`OG images unavailable, pages fall back to their section card: ${errMsg(e)}`);
        return { ...empty, fitnessYearDecks };
      }
    },
  };
}
