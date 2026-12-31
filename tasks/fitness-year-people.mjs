// @ts-check
/**
 * The year's people: a reel per group James trained with, and an Instagram carousel (one top
 * post, a slide per group) to tag them in. The stats reel (tasks/fitness-year-share.mjs) is
 * about the numbers; these are about who was there.
 *
 *   groupOf        which group a session belongs to (its title and tag)
 *   assessGroups   the groups that earned a reel this year: enough sessions, and enough
 *                  photos with somebody else in them. A regular thing the rules do not know
 *                  (a new class, a new club) earns one under its own name.
 *   peopleModel    a deck per group (its scenes, for reel/people/) and the carousel's slides
 *   preparePeople  the photos the decks use, cropped-ready and copied next to the bundle
 *   renderPeople   the reels (MP4, 1080×1920) and the slides (JPEG, 1080×1440), each cached
 *                  by a hash of its own deck, so one new session redraws one group
 *
 * Every year works with no help: the photos with the most people in them, spread over the
 * year. tasks/year-people/<year>.json (optional) curates it: the photos and their order, the
 * line of James's to quote, the handles to tag, the club's numbers.
 *
 * People: faces are DETECTED (scripts/photo-faces.py) to count them and to crop, never
 * recognised, and nobody is named: James does that in the post's description or over the reel.
 */
import fs from 'node:fs/promises';
import fss from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { getSharp } from '../scripts/generate-og-images.mjs';
import { loadPhoto } from './fitness-og-images.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Bump when the photos or the encode change in a way the deck's hash would not see. */
export const PEOPLE_VERSION = 'pp1';
/** What earns a group a reel. */
export const MIN_SESSIONS = 12;
export const MIN_PHOTOS = 6;
/** The first year with people reels: the ones before it are finished. */
export const FIRST_YEAR = 2026;

const silentLogger = { info() {}, warn() {}, error() {}, debug() {} };
/** @param {unknown} e */
const errMsg = (e) => (e instanceof Error ? e.message : String(e));
/** @param {string} s */
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');
const DM = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' });
/** @param {string} iso */
const dm = (iso) => DM.format(new Date(iso)).replace('Sept', 'Sep');
/** @param {number} n */
const thousands = (n) => Math.round(n).toLocaleString('en-GB');

/**
 * The groups James keeps going back to, first match wins. `a`/`b` are the group's inks,
 * `show` its scenes in order (one with nothing to show is dropped).
 */
export const GROUPS = [
  { id: 'parkrun', name: 'parkrun', a: '#4B2E83', b: '#FFA300', unit: 'parkruns', show: ['cover', 'conveyor', 'big', 'quote', 'thanks'], thanks: 'See you Saturday',
    match: (/** @type {any} */ e) => /parkrun/i.test(e.title) },
  { id: 'bsrc', name: 'Bingham Sunday Running Club', short: 'Sunday Running Club', a: '#F25B1C', b: '#2148C0', unit: 'Sundays', show: ['cover', 'flipbook', 'big', 'pan', 'quote', 'thanks'], thanks: 'See you Sunday',
    match: (/** @type {any} */ e) => /Bingham Sunday Running Club/i.test(e.title) },
  { id: 'dean', name: 'PT with Dean', short: 'PT with Dean', a: '#2148C0', b: '#F2C13C', unit: 'sessions', show: ['cover', 'booth', 'big', 'pan', 'slam', 'quote', 'thanks'], thanks: 'Same time next week',
    match: (/** @type {any} */ e) => /\bPT\b|Bingham Bootcamp/i.test(e.title) },
  { id: 'pilates', name: 'Anasa Pilates', a: '#B5482F', b: '#E9B872', unit: 'classes', show: ['cover', 'springs', 'big', 'quote', 'thanks'], thanks: 'Feet back in straps soon',
    match: (/** @type {any} */ e) => e.tag === 'pilates' },
  { id: 'code', name: 'Code Fitness', a: '#8B5CF6', b: '#FF4FA3', dark: true, unit: 'classes', show: ['cover', 'neon', 'pile', 'pan', 'quote', 'thanks'], thanks: 'Same again tomorrow?',
    match: (/** @type {any} */ e) => ['hybrid', 'hiit', 'spin', 'strength'].includes(e.tag) && /class|bootcamp|hybrid|spin/i.test(e.title) && !e.isRace },
  { id: 'race', name: 'The race day crew', short: 'Race day crew', a: '#D32E84', b: '#F2C13C', unit: 'start lines', show: ['cover', 'road', 'big', 'quote', 'thanks'], thanks: 'See you at the start line',
    match: (/** @type {any} */ e) => e.isRace || (e.tag === 'run' && /\b(5k|10k|half|marathon|trot|stumble|run -)/i.test(e.title) && !/zone|sprint/i.test(e.title)) },
];
/** The order the reels and the slides come in. */
export const GROUP_ORDER = ['dean', 'bsrc', 'code', 'parkrun', 'pilates', 'race'];
/** Inks for a group the rules do not know. */
const SPARE = [['#00838A', '#F2C13C'], ['#2E5BBA', '#F25B1C'], ['#5E8C31', '#D32E84']];
/** Things done alone, whatever the photos say. */
const SOLO = /bedtime|press ups?|walk|zone \d|sprints?|recovery|morning run/i;

/** The group a session belongs to, or ''. @param {any} e an index entry @param {any} [curated] */
export function groupOf(e, curated) {
  for (const [id, slugs] of Object.entries(curated?.move || {})) if (/** @type {string[]} */ (slugs).includes(e.slug)) return id;
  return GROUPS.find((g) => g.match({ ...e, title: String(e.title || '') }))?.id || '';
}

/** "Hotpod Yoga Class (#3)" → "hotpod yoga": one key per regular thing. @param {string} title */
export const seriesKey = (title) => String(title || '').toLowerCase().replace(/\(?#?\d+\)?/g, '').replace(/\b(class|session)\b/g, '').replace(/[^\p{L} &]/gu, ' ').replace(/\s+/g, ' ').trim();

/** Faces worth framing: the ones near the biggest in size, not strangers in the background. @param {number[][]} faces */
export function mainFaces(faces) {
  const top = Math.max(0, ...(faces || []).map((f) => f[3]));
  return (faces || []).filter((f) => f[3] >= top * 0.33);
}

/** @param {any} info  scripts/photo-faces.py's answer for one photo */
const peopleIn = (info) => mainFaces(info?.faces || []).length;

/**
 * Photos with somebody else in them, best first by how many, no more than one a session until
 * every session has had one, at most `max`, spread over the year.
 * @param {{ url: string, slug: string, date: string, n: number }[]} photos @param {number} max
 */
export function pickPeoplePhotos(photos, max) {
  const good = photos.filter((p) => p.n >= 2).sort((a, b) => b.n - a.n || a.date.localeCompare(b.date));
  /** @type {Set<string>} */
  const seen = new Set();
  const first = good.filter((p) => (seen.has(p.slug) ? false : (seen.add(p.slug), true)));
  const rest = good.filter((p) => !first.includes(p));
  return [...first, ...rest].slice(0, max);
}

/**
 * The groups that earned a reel, in GROUP_ORDER, then any new regular thing by its sessions.
 * @param {any[]} entries  the index's sessions @param {number} year
 * @param {{ faces?: Record<string, any>, curated?: any }} [o]  faces: photo url → faces
 */
export function assessGroups(entries, year, o = {}) {
  const inYear = entries.filter((e) => String(e.startTime || '').startsWith(`${year}-`)).sort((a, b) => a.startTime.localeCompare(b.startTime));
  /** @type {Map<string, any[]>} */
  const by = new Map();
  const add = (/** @type {string} */ k, /** @type {any} */ e) => by.set(k, [...(by.get(k) || []), e]);
  for (const e of inYear) {
    const id = groupOf(e, o.curated);
    if (id) add(id, e);
    else if (!SOLO.test(e.title || '')) { const k = seriesKey(e.title); if (k) add(`new:${k}`, e); }
  }
  const out = [];
  let spare = 0;
  for (const [id, sessions] of by) {
    const photos = sessions.flatMap((e) => (e.photoUrls || []).map((/** @type {string} */ url, /** @type {number} */ i) => ({ url, ref: `${e.slug}#${i}`, slug: e.slug, date: e.startTime, title: e.title, n: peopleIn(o.faces?.[url]) })));
    const shared = photos.filter((p) => p.n >= 2).length;
    const picked = o.curated?.groups?.[id]?.photos?.length || 0;
    if (sessions.length < MIN_SESSIONS || Math.max(shared, picked) < MIN_PHOTOS) continue;
    const known = GROUPS.find((g) => g.id === id);
    const [a, b] = SPARE[spare % SPARE.length];
    if (!known) spare++;
    const base = known || { id: id.replace(/^new:/, '').replace(/[^a-z0-9]+/g, '-'), name: String(sessions.at(-1).title).replace(/\s*\(?#?\d+\)?\s*$/, '').replace(/\s+class$/i, ''), a, b, unit: 'sessions', show: ['cover', 'pile', 'big', 'thanks'], thanks: 'Same again next year' };
    out.push({ ...base, sessions, photos });
  }
  const rank = (/** @type {any} */ g) => { const i = GROUP_ORDER.indexOf(g.id); return i < 0 ? GROUP_ORDER.length : i; };
  return out.sort((x, y) => rank(x) - rank(y) || y.sessions.length - x.sessions.length);
}

/** The call-outs of a group: three or four numbers. @param {any} g @param {any} curated */
export function callouts(g, curated) {
  const s = g.sessions;
  const sum = (/** @type {string} */ k) => s.reduce((/** @type {number} */ t, /** @type {any} */ e) => t + (Number(e[k]) || 0), 0);
  const hours = { n: thousands(sum('durationSeconds') / 3600), unit: 'h', label: 'together' };
  const months = new Set(s.map((/** @type {any} */ e) => e.startTime.slice(0, 7))).size;
  const count = (/** @type {RegExp} */ re) => s.filter((/** @type {any} */ e) => re.test(e.title)).length;
  const list = [{ n: thousands(s.length), unit: '', label: g.unit }];
  if (g.id === 'bsrc') {
    const c = curated?.club;
    if (c?.runners) {
      const top = [...c.sundays].sort((x, y) => y.runners - x.runners)[0];
      return [
        { n: String(c.sundays.length), unit: '', label: 'club Sundays' },
        { n: String(c.runners), unit: '', label: 'different runners' },
        { n: thousands(c.km), unit: 'km', label: 'run between everyone' },
        { n: String(top.runners), unit: '', label: `runners on ${dm(`${top.date}T12:00:00Z`)}, the record` },
      ];
    }
    list.push({ n: thousands(sum('distanceMeters') / 1000), unit: 'km', label: 'at chatting pace' });
  } else if (g.id === 'parkrun') {
    const where = new Set(s.map((/** @type {any} */ e) => String(e.title).replace(/\s*parkrun.*$/i, '').replace(/^NYD$/i, 'Newark').trim()).filter(Boolean));
    list.push({ n: String(where.size), unit: '', label: 'different courses' }, { n: thousands(sum('distanceMeters') / 1000), unit: 'km', label: 'round and round' });
  } else if (g.id === 'dean') {
    list.splice(0, 1, { n: String(s.length - count(/bootcamp/i)), unit: '', label: 'PT sessions' }, { n: String(count(/bootcamp/i)), unit: '', label: 'bootcamps in a field' });
    list.push(hours, { n: thousands(sum('totalWeightKg') / 1000), unit: 't', label: 'moved, one rep at a time' });
  } else if (g.id === 'race') {
    list.push({ n: thousands(sum('distanceMeters') / 1000), unit: 'km', label: 'raced' }, hours);
  } else {
    list.push(hours, { n: String(months), unit: '', label: 'months in a row' });
    if (months < 3 || !consecutive(s)) list.pop();
  }
  return list.filter((x) => x.n !== '0');
}

/** Whether the months with a session run without a gap. @param {any[]} s */
function consecutive(s) {
  const m = [...new Set(s.map((e) => Number(e.startTime.slice(0, 4)) * 12 + Number(e.startTime.slice(5, 7))))].sort((a, b) => a - b);
  return m.length > 0 && m[m.length - 1] - m[0] === m.length - 1;
}

/** The kinds of class in a group, most first. @param {any[]} sessions */
export function kindsOf(sessions) {
  const KINDS = /** @type {[string, RegExp][]} */ ([['Hyrox', /hyrox/i], ['Hybrid', /hybrid/i], ['Bootcamp', /bootcamp/i], ['Spin', /spin/i]]);
  /** @type {Map<string, number>} */
  const n = new Map();
  for (const e of sessions) { const k = (/spin/i.test(e.title) ? 'Spin' : KINDS.find(([, re]) => re.test(e.title))?.[0]) || ''; if (k) n.set(k, (n.get(k) || 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count }));
}

/**
 * The decks and the slides, photos as urls (preparePeople turns them into files).
 * @param {any[]} entries @param {number} year @param {{ faces?: Record<string, any>, curated?: any }} [o]
 */
export function peopleModel(entries, year, o = {}) {
  const cur = o.curated || {};
  const groups = assessGroups(entries, year, o);
  const outOf = groups.length;
  const bySlug = new Map(entries.map((e) => [e.slug, e]));
  /** A curated photo ref ("slug#n", or "slug#n@x,y,w,h" to say who to frame, in fractions) or a url → { url, date, title }; null when the photo is gone. */
  const photo = (/** @type {any} */ ref) => {
    if (!ref) return null;
    if (/^https:/.test(ref)) return { url: ref, date: '', title: '' };
    const [at, look] = String(ref).split('@');
    const [slug, i] = at.split('#');
    const e = bySlug.get(slug);
    const url = e?.photoUrls?.[Number(i) || 0];
    return url ? { url, date: dm(e.startTime), title: String(e.title || ''), ...(look ? { look: look.split(',').map(Number) } : {}) } : null;
  };
  const decks = groups.map((g, gi) => {
    const c = cur.groups?.[g.id] || {};
    const auto = pickPeoplePhotos(g.photos, 40).map((p) => photo(p.ref)).filter(Boolean);
    const chosen = (c.photos || []).map(photo).filter(Boolean);
    // curated first; with no curation, the picks in date order after the best one
    const photos = /** @type {any[]} */ (chosen.length >= MIN_PHOTOS ? chosen : auto);
    const cover = photo(c.cover) || photos[0];
    const inOrder = [...photos].sort((x, y) => dateOf(x, bySlug) - dateOf(y, bySlug));
    /** @type {Record<string, () => any>} */
    const make = {
      cover: () => ({ photo: cover, flick: photos.filter((p) => p.url !== cover.url).slice(0, 5), count: String(g.sessions.length), unit: g.unit }),
      booth: () => photos.length >= 9 && { photos: photos.slice(0, 24) },
      flipbook: () => {
        const days = (cur.club?.sundays || []).filter((/** @type {any} */ d) => d.photo).map((/** @type {any} */ d) => ({ url: d.photo, date: dm(`${d.date}T12:00:00Z`), title: '', n: d.runners }));
        const own = inOrder.map((p) => ({ ...p, n: 0 }));
        const list = days.length >= 8 ? days : own;
        return list.length >= 8 && { photos: list.slice(0, 32) };
      },
      conveyor: () => ({ photos: photos.slice(0, 22) }),
      springs: () => ({ photos: photos.slice(0, 16) }),
      pile: () => ({ photos: photos.slice(0, 26) }),
      neon: () => { const kinds = kindsOf(g.sessions); return kinds.length >= 2 && { kinds: kinds.slice(0, 4), photos: photos.slice(0, 12) }; },
      road: () => {
        const stops = (c.road || []).map((/** @type {any} */ x) => ({ ...photo(x.photo), title: x.title, sub: x.sub })).filter((/** @type {any} */ x) => x.url);
        const own = inOrder.slice(0, 18).map((p) => ({ ...p, sub: p.date }));
        const list = stops.length >= 5 ? stops : own;
        return list.length >= 5 && { stops: list };
      },
      slam: () => { const shots = (c.slam?.shots || []).map((/** @type {any} */ x) => ({ ...photo(x.photo), big: x.big, small: x.small })).filter((/** @type {any} */ x) => x.url); return shots.length >= 3 && { title: c.slam.title, shots }; },
      big: () => ({ items: callouts(g, cur).slice(0, 4), photos: (c.big || []).map(photo).filter(Boolean).concat(photos.slice(5)).slice(0, 4) }),
      pan: () => { const p = photo(c.pan?.photo); return p && { photo: p, title: c.pan.title, sub: c.pan.sub || '', back: !!c.pan.back }; },
      quote: () => { const p = photo(c.quote?.photo); return p && { photo: p, text: c.quote.text, when: c.quote.when || '' }; },
      thanks: () => ({ photos, line: g.thanks }),
    };
    const scenes = g.show.map((/** @type {string} */ id) => { const s = make[id]?.(); return s ? { id, ...s } : null; }).filter(Boolean);
    return {
      id: g.id, year, n: gi + 1, outOf, name: g.name, short: g.short || g.name, a: g.a, b: g.b, dark: !!g.dark,
      count: g.sessions.length, unit: g.unit, tags: c.tags || [], scenes,
      post: { photos: (c.post || []).map(photo).filter(Boolean).concat(photos).filter((/** @type {any} */ p, /** @type {number} */ i, /** @type {any[]} */ l) => l.findIndex((q) => q.url === p.url) === i).slice(0, 5) },
    };
  });
  // the top post: a photo or two from every group, and its name
  const topPhotos = (cur.top?.photos || []).map(photo).filter(Boolean);
  const mixed = [0, 1, 2].flatMap((i) => decks.map((d) => d.post.photos[i])).filter(Boolean);
  const top = decks.length ? {
    id: 'top', year, line: cur.top?.line || '', photos: (topPhotos.length >= 9 ? topPhotos : mixed).slice(0, 9),
    groups: decks.map((d) => ({ name: d.short, count: d.count, unit: d.unit, a: d.a })),
  } : null;
  return { year, decks, top };
}

/** @param {any} p @param {Map<string, any>} bySlug */
function dateOf(p, bySlug) {
  for (const e of bySlug.values()) if ((e.photoUrls || []).includes(p.url)) return Date.parse(e.startTime);
  return 0;
}

// ---------------------------------------------------------------------------
// Faces and photos

/** The Python with onnxruntime: $FACES_PYTHON, else Jarvis's venv, else none. */
export function facesPython(env = process.env, home = os.homedir()) {
  const p = env.FACES_PYTHON || path.join(home, 'jarvis/.venv/bin/python');
  return fss.existsSync(p) ? p : '';
}

/**
 * Faces for every photo url, kept in `<cacheDir>/faces.json` so a photo is looked at once.
 * No Python, no photo: that photo has no faces (it is cropped to its middle, and never
 * counts as a photo of people).
 * @param {string[]} urls @param {{ cacheDir: string, logger?: any, offline?: boolean, fetchImpl?: typeof fetch, python?: string }} o
 * @returns {Promise<Record<string, { w: number, h: number, faces: number[][] }>>}
 */
export async function photoFaces(urls, o) {
  const logger = o.logger || silentLogger;
  const file = path.join(o.cacheDir, 'faces.json');
  /** @type {Record<string, any>} */
  let known = {};
  try { known = JSON.parse(await fs.readFile(file, 'utf8')); } catch { /* first time */ }
  const todo = [...new Set(urls)].filter((u) => !(u in known));
  const python = o.python ?? facesPython();
  if (todo.length && python) {
    const dir = path.join(o.cacheDir, 'photos');
    /** @type {Map<string, string>} */
    const at = new Map();
    let i = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (i < todo.length) {
        const u = todo[i++];
        try { await loadPhoto(u, dir, o); at.set(path.resolve(dir, `${sha(u)}.img`), u); } catch (e) { logger.debug(`people: photo unavailable (${errMsg(e)})`); }
      }
    }));
    try {
      const out = await run(python, [path.join(ROOT, 'scripts/photo-faces.py')], [...at.keys()].join('\n'));
      for (const [p, info] of Object.entries(JSON.parse(out))) if (info && at.has(p)) known[/** @type {string} */ (at.get(p))] = info;
      await fs.writeFile(file, JSON.stringify(known));
    } catch (e) { logger.warn(`People reels: no faces found (${errMsg(e)}); crops fall back to the middle`); }
  }
  return known;
}

/** @param {string} cmd @param {string[]} args @param {string} input @returns {Promise<string>} */
function run(cmd, args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err.trim().split('\n').pop() || `exit ${code}`))));
    p.stdin.on('error', () => {});
    p.stdin.end(input);
  });
}

/** The union of the main faces, as [x, y, w, h] fractions; the upper middle when there are none. @param {any} info */
export function focusOf(info) {
  const f = mainFaces(info?.faces || []);
  if (!f.length) return [0.3, 0.25, 0.4, 0.3];
  const x = Math.min(...f.map((r) => r[0])), y = Math.min(...f.map((r) => r[1]));
  return [x, y, Math.max(...f.map((r) => r[0] + r[2])) - x, Math.max(...f.map((r) => r[1] + r[3])) - y].map((v) => Math.round(v * 1e4) / 1e4);
}

/**
 * Every photo in the decks as a file under `<dir>` (a large and a small JPEG) and each photo
 * object given { src, sm, w, h, f }: where it is, its size, what to keep in frame. A photo
 * that will not load is dropped, and a scene left without one goes with it.
 * @param {any} model @param {Record<string, any>} faces @param {string} dir
 * @param {{ cacheDir: string, logger?: any, offline?: boolean, fetchImpl?: typeof fetch }} o
 */
export async function preparePeople(model, faces, dir, o) {
  const sharp = await getSharp();
  await fs.mkdir(dir, { recursive: true });
  /** @type {Map<string, Promise<any>>} */
  const made = new Map();
  const one = (/** @type {any} */ p) => {
    if (!made.has(p.url)) made.set(p.url, (async () => {
      const name = sha(p.url).slice(0, 16);
      const [lg, sm] = [path.join(dir, `${name}.jpg`), path.join(dir, `${name}-s.jpg`)];
      if (!fss.existsSync(lg) || !fss.existsSync(sm)) {
        const buf = await loadPhoto(p.url, path.join(o.cacheDir, 'photos'), o);
        const up = sharp(buf).rotate();
        await up.clone().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86 }).toFile(lg);
        await up.clone().resize(760, 760, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(sm);
      }
      const m = await sharp(lg).metadata();
      return { src: path.basename(lg), sm: path.basename(sm), w: m.width, h: m.height, f: focusOf(faces[p.url]) };
    })().catch((e) => { (o.logger || silentLogger).debug(`people: photo dropped (${errMsg(e)})`); return null; }));
    return made.get(p.url);
  };
  /** @param {any} v @returns {Promise<any>} */
  const walk = async (v) => {
    if (Array.isArray(v)) return (await Promise.all(v.map(walk))).filter((x) => x !== null);
    if (v && typeof v === 'object') {
      if (typeof v.url === 'string') { const got = await one(v); if (!got) return null; const { url, look, ...rest } = v; return { ...rest, ...got, ...(look ? { f: look } : {}) }; }
      const pairs = await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await walk(x)]));
      return Object.fromEntries(pairs);
    }
    return v;
  };
  const out = await walk(model);
  for (const d of out.decks) d.scenes = d.scenes.filter((/** @type {any} */ s) => s.photo !== null && !(Array.isArray(s.photos) && !s.photos.length && s.id !== 'big'));
  return out;
}

/** tasks/year-people/<year>.json, or {}. @param {number} year */
export async function curationFor(year) {
  try { return JSON.parse(await fs.readFile(path.join(ROOT, 'tasks/year-people', `${year}.json`), 'utf8')); } catch (e) {
    if (/** @type {any} */ (e).code === 'ENOENT') return {};
    throw e;
  }
}

/**
 * @typedef {{ id: string, name: string, url: string, file: string, seconds: number, poster: string, tags: string[] }} PeopleReel
 * @typedef {{ n: number, id: string, name: string, url: string, file: string, tags: string[] }} PeopleSlide
 */

/**
 * The people reels and the carousel for one year. Never throws: a group that fails to render
 * is logged and left out.
 * @param {any[]} entries @param {{ key: string, outDir?: string, cacheDir?: string, urlBase?: string, logger?: any, offline?: boolean,
 *   fetchImpl?: typeof fetch, chrome?: string, serveUrl?: string, curated?: any, faces?: Record<string, any>, only?: string[],
 *   render?: { group: Function, slide: Function } }} opts
 * @returns {Promise<{ reels: PeopleReel[], slides: PeopleSlide[], rendered: number, cached: number }>}
 */
export async function renderPeople(entries, opts) {
  const logger = opts.logger || silentLogger;
  const cacheDir = opts.cacheDir || '.cache/og';
  const urlBase = (opts.urlBase || '/life/share').replace(/\/+$/, '');
  const rel = path.posix.join('roundup', opts.key);
  const cache = path.join(cacheDir, rel);
  const out = path.join(opts.outDir || 'public/personal/life/share', rel);
  const none = { reels: [], slides: [], rendered: 0, cached: 0 };
  const year = Number(opts.key.replace(/^year-/, ''));
  if (!(year >= FIRST_YEAR)) return none;
  try {
    const curated = opts.curated ?? await curationFor(year);
    const inYear = entries.filter((e) => String(e.startTime || '').startsWith(`${year}-`));
    const club = (curated.club?.sundays || []).map((/** @type {any} */ d) => d.photo).filter(Boolean);
    const faces = opts.faces ?? await photoFaces([...inYear.flatMap((e) => e.photoUrls || []), ...club], { cacheDir, logger, offline: opts.offline, fetchImpl: opts.fetchImpl });
    const plain = peopleModel(entries, year, { faces, curated });
    if (!plain.decks.length) return none;
    const reel = await import('./fitness-year-reel.mjs');
    const dir = path.join(cacheDir, 'people-photos');
    const model = await preparePeople(plain, faces, dir, { cacheDir, logger, offline: opts.offline, fetchImpl: opts.fetchImpl });
    const source = await reel.reelSourceHash();
    await fs.mkdir(cache, { recursive: true });
    await fs.mkdir(out, { recursive: true });
    let rendered = 0, cached = 0;
    /** @type {string | null} */
    let serveUrl = null;
    let chrome = '';
    const ready = async () => {
      if (serveUrl) return;
      chrome = opts.chrome ?? await reel.ensureChrome(logger);
      serveUrl = opts.serveUrl ?? await reel.bundleReel();
      if (!opts.serveUrl) await fs.cp(dir, path.join(serveUrl, 'public/people'), { recursive: true });
    };
    const draw = opts.render || { group: reel.renderPeopleReel, slide: reel.renderPeopleSlide };
    /** Make `files` unless they were made from the same thing. @returns {Promise<any>} */
    const once = async (/** @type {string} */ name, /** @type {any} */ props, /** @type {string[]} */ files, /** @type {() => Promise<any>} */ make) => {
      const hash = sha([PEOPLE_VERSION, source, JSON.stringify(props)].join('\n'));
      const note = path.join(cache, `${name}.json`);
      let info = null;
      try { const was = JSON.parse(await fs.readFile(note, 'utf8')); if (was.hash === hash && files.every((f) => fss.existsSync(path.join(cache, f)))) info = was.info; } catch { /* not made yet */ }
      if (info) cached++;
      else { await ready(); info = await make(); await fs.writeFile(note, JSON.stringify({ hash, info })); rendered++; }
      for (const f of files) await fs.copyFile(path.join(cache, f), path.join(out, f));
      return info;
    };
    /** @type {PeopleReel[]} */
    const reels = [];
    /** @type {PeopleSlide[]} */
    const slides = [];
    const decks = model.decks.filter((/** @type {any} */ d) => !opts.only || opts.only.includes(d.id));
    const posts = [...(model.top && (!opts.only || opts.only.includes('top')) ? [model.top] : []), ...decks.map((/** @type {any} */ d) => ({ ...d.post, id: d.id, year, name: d.name, short: d.short, a: d.a, b: d.b, dark: d.dark, count: d.count, unit: d.unit, tags: d.tags }))];
    for (const [i, p] of posts.entries()) {
      const f = `post-${i + 1}.jpg`;
      try {
        await once(`post-${p.id}-${i + 1}`, p, [f], () => draw.slide({ slide: { ...p, n: i + 1, outOf: posts.length }, output: path.join(cache, f), chrome, serveUrl }));
        slides.push({ n: slides.length + 1, id: p.id, name: p.id === 'top' ? `The people of ${year}` : p.name, url: `${urlBase}/${rel}/${f}`, file: `${opts.key}-post-${i + 1}-${p.id}.jpg`, tags: p.tags || [] });
      } catch (e) { logger.warn(`People slide ${p.id}: ${errMsg(e)}`); }
    }
    for (const d of decks) {
      const { post, tags, ...deck } = d;
      const files = [`people-${d.id}.mp4`, `people-${d.id}.jpg`];
      try {
        const info = await once(`people-${d.id}`, deck, files, () => draw.group({ deck, video: path.join(cache, files[0]), poster: path.join(cache, files[1]), chrome, serveUrl }));
        reels.push({ id: d.id, name: d.name, url: `${urlBase}/${rel}/${files[0]}`, file: `${opts.key}-people-${d.id}.mp4`, seconds: Math.round(info.seconds), poster: `${urlBase}/${rel}/${files[1]}`, tags });
      } catch (e) { logger.warn(`People reel ${d.id}: ${errMsg(e)}`); }
    }
    return { reels, slides, rendered, cached };
  } catch (e) {
    logger.warn(`People reels ${opts.key}: ${errMsg(e)}`);
    return none;
  }
}
