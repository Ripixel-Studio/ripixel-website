// @ts-check
/**
 * The year in review, shareable: a deck of Instagram story cards (1080×1920) and one
 * video made from them, for /life/roundup/year-<YYYY>.
 *
 * Everything comes from the year review model (tasks/fitness-year-review.mjs
 * `buildYearReview`), never from FitGlue's year file, which stays empty until the year
 * ends. The deck is a run of zine pages: the cover, the numbers, the shape of the year,
 * every single day, race day, the PBs, the awards, the next issue. Every card carries the
 * page's link in a yellow band clear of Instagram's top and bottom UI bands, and is
 * numbered "3 / 8".
 *
 *   yearDeckModel   review → the deck: what goes on each scene (pure; played by the
 *                   Remotion project in reel/, tasks/fitness-year-reel.mjs)
 *   withYearReview  the year roundup's OG card (tasks/fitness-og-images.mjs) with the
 *                   review's numbers in place of the empty year file's zeros
 *   yearReviewsFor  the reviews for the build's year roundups, built the way the roundup
 *                   view task builds them
 *   renderYearDeck  the reel rendered: a card per scene (its hold frame), the Reel cut
 *                   (one MP4) and the Story cut in ≤ 58 s parts, cached by a hash of the
 *                   deck and the reel's source. No Chrome, or a render that fails: logged,
 *                   no deck.
 *
 * Files: public/personal/life/share/roundup/year-<YYYY>/story-01.png … story-NN.png,
 * reel.mp4 and story-1.mp4 …, cached under .cache/og/ at the same paths with deck.json
 * (the props, for scripts/reel-preview.mjs). Nothing here fails the build.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

import { getSharp } from '../scripts/generate-og-images.mjs';
import { storyContext } from './fitness-roundup-story.mjs';
import { buildYearReview } from './fitness-year-review.mjs';
import { TYPE_INKS } from './fitness-theme.mjs';
import { loadPhoto } from './fitness-og-images.mjs';
import { clip } from './fitness-off-clock.mjs';

/** Bump when the drawing or the encode changes in a way the SVG hash would not see. */
export const DECK_VERSION = 'yr2';

const silentLogger = { info() {}, warn() {}, error() {}, debug() {} };
/** @param {unknown} e */
const errMsg = (e) => (e instanceof Error ? e.message : String(e));
/** @param {string} s */
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');

/** `fit-type--run` → the run ink's hex; unknown → the "other" ink. @param {unknown} typeClass */
export function inkOf(typeClass) {
  const key = String(typeClass || '').replace(/^fit-type--/, '');
  return (TYPE_INKS[/** @type {keyof typeof TYPE_INKS} */ (key)] || TYPE_INKS.other).type;
}

// ---------------------------------------------------------------------------
// The deck

/** The order the numbers card prefers, eight of them. */
const NUMBER_ORDER = ['sessions', 'hours', 'km', 'tonnes', 'days', 'streak', 'pbs', 'races', 'kcal', 'climb', 'countries'];
/** Awards worth a story, in order; the rest fill in after. */
const AWARD_ORDER = ['MARATHON EFFORT', 'ALARM CLOCK', 'SECOND HOME', 'HEAVY LIFTING', 'REGULAR', 'FURTHEST', 'FAVOURITE DAY', 'NIGHT SHIFT', 'RED LINE', 'DOUBLE DAY'];
const BIG_RACE = /MARATHON|HYROX|ULTRA|WEEKEND|BIG DAY/i;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Every day of the year as month blocks: `review.days.cols` is week columns padded to a
 * Monday, so the n-th real cell is the n-th day of the year.
 * @param {any} days @param {number} year
 * @returns {{ name: string, lead: number, days: { ink: string, race: boolean, future: boolean, rest: boolean }[] }[]}
 */
export function monthBlocks(days, year) {
  const cells = (days?.cols || []).flatMap((/** @type {any} */ c) => c?.cells || []).filter((/** @type {any} */ c) => c && !c.blank);
  /** @type {{ name: string, lead: number, days: any[] }[]} */
  const months = MON.map((name, m) => ({ name, lead: (new Date(Date.UTC(year, m, 1)).getUTCDay() + 6) % 7, days: [] }));
  cells.forEach((/** @type {any} */ c, i) => {
    const d = new Date(Date.UTC(year, 0, 1 + i));
    if (d.getUTCFullYear() !== year) return;
    months[d.getUTCMonth()].days.push({ ink: c.typeClass ? inkOf(c.typeClass) : '', race: !!c.race, future: !!c.future, rest: !c.typeClass && !c.future });
  });
  return months;
}

/** The tags a year used, most first, as legend chips. @param {any} days */
function legendOf(days) {
  if (Array.isArray(days?.legend) && days.legend.length) {
    return days.legend.filter((/** @type {any} */ l) => l && l.typeClass).map((/** @type {any} */ l) => ({ label: String(l.tagLabel || l.typeKey || ''), ink: inkOf(l.typeClass), n: Number(l.n) || 0 }));
  }
  /** @type {Map<string, number>} */
  const count = new Map();
  for (const c of (days?.cols || []).flatMap((/** @type {any} */ c) => c?.cells || [])) if (c?.typeClass) count.set(c.typeClass, (count.get(c.typeClass) || 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([tc, n]) => {
    const key = tc.replace(/^fit-type--/, '');
    return { label: key.charAt(0).toUpperCase() + key.slice(1), ink: inkOf(tc), n };
  });
}

/** Up to `n` race tickets: PBs and the big ones first, then shown in date order. @param {any[]} tickets @param {number} n */
export function pickTickets(tickets, n) {
  const list = (tickets || []).map((t, i) => ({ t, i, score: (t.pb ? 2 : 0) + (BIG_RACE.test(`${t.stamp} ${t.title}`) ? 1.5 : 0) }));
  return list.sort((a, b) => b.score - a.score || b.i - a.i).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.t);
}

/** Up to three PB progressions: the shortest run, the longest run, the top lift. @param {any[]} featured */
export function pickProgressions(featured) {
  const list = (featured || []).filter((f) => f && f.d && f.w && f.h);
  const isLift = (/** @type {any} */ f) => /kg|lb/.test(`${f.from} ${f.to}`);
  const runs = list.filter((f) => !isLift(f));
  const lifts = list.filter(isLift);
  /** @type {any[]} */
  const out = [];
  if (runs[0]) out.push(runs[0]);
  const long = runs.find((f) => /^MARATHON$/i.test(f.name)) || runs.find((f) => /HALF/i.test(f.name)) || runs[1];
  if (long && !out.includes(long)) out.push(long);
  if (lifts[0]) out.push(lifts[0]);
  for (const f of list) if (out.length < 3 && !out.includes(f)) out.push(f);
  return out.slice(0, 3);
}

/**
 * What goes on each card. Cards with nothing to say (no races, no PBs, no awards) are left
 * out and the rest renumbered.
 * @param {any} review  buildYearReview's output
 * @param {{ url?: string, siteUrl?: string }} [opts]  url: the page path (/life/roundup/year-2026)
 */
export function yearDeckModel(review, opts = {}) {
  const year = Number(review?.year) || new Date().getUTCFullYear();
  const pagePath = opts.url || `/life/roundup/year-${year}`;
  const site = String(opts.siteUrl || 'https://james.ripixel.co.uk').replace(/\/+$/, '');
  const href = `${site}${pagePath}`;
  const link = href.replace(/^https?:\/\//, '');
  const numbers = Array.isArray(review?.numbers) ? review.numbers : [];
  const byKey = new Map(numbers.map((/** @type {any} */ n) => [n.key, n]));
  const num = (/** @type {string} */ k) => byKey.get(k);
  const picked = [...NUMBER_ORDER.map((k) => num(k)).filter(Boolean), ...numbers.filter((/** @type {any} */ n) => !NUMBER_ORDER.includes(n.key))].slice(0, 8);

  /** @type {any[]} */
  const cards = [];
  const cover = review?.cover || {};
  cards.push({
    id: 'cover', label: 'Cover',
    photos: (cover.photos || []).filter((/** @type {any} */ p) => p && /^https:\/\//.test(p.url)).slice(0, 5).map((/** @type {any} */ p) => ({ url: p.url, title: String(p.title || ''), ink: inkOf(p.typeClass) })),
    sticker: cover.sticker?.value ? { value: String(cover.sticker.value), label: String(cover.sticker.label || '') } : null,
    lines: (cover.lines || []).slice(0, 3).map((/** @type {any} */ l) => ({ stamp: String(l.stamp || ''), title: String(l.title || ''), ink: inkOf(l.typeClass) })),
    strap: ['hours', 'km', 'races'].map((k) => num(k)).filter(Boolean).map((/** @type {any} */ n) => `${n.display}${n.unit && n.unit.length <= 2 ? n.unit : ''} ${n.unit && n.unit.length > 2 ? `${n.unit} ` : ''}${n.label}`.replace(/\s+/g, ' ').trim()),
  });
  const be = review?.bookends;
  if (be?.first && be?.last) {
    const end = (/** @type {any} */ b) => ({ n: Number(b.n) || 0, title: clip(b.title, 34), date: String(b.date || ''), photo: /^https:\/\//.test(b.photo || '') ? b.photo : '', ink: inkOf(b.typeClass) });
    cards.push({ id: 'start', label: 'It all started', first: end(be.first), last: end(be.last) });
  }
  if (picked.length) {
    cards.push({ id: 'numbers', label: 'The numbers', numbers: picked.map((/** @type {any} */ n) => ({ display: String(n.display), unit: String(n.unit || ''), label: String(n.label || ''), quip: String(n.quip || '') })) });
  }
  // on last year: the standout gains (tasks/fitness-year-vs.mjs), right after the numbers
  const vs = review?.vs;
  if (vs && Array.isArray(vs.items) && vs.items.length) {
    cards.push({ id: 'vs', label: 'On last year', year: Number(vs.year) || year - 1,
      items: vs.items.slice(0, 6).map((/** @type {any} */ x) => ({ big: String(x.big || ''), what: String(x.what || ''), detail: String(x.detail || ''), ink: x.typeClass ? inkOf(x.typeClass) : '' })) });
  }
  if (review?.days?.cols?.length) {
    const active = Number(review.days.active) || 0;
    const blocks = monthBlocks(review.days, year);
    const counted = blocks.reduce((t, m) => t + m.days.filter((d) => !d.future).length, 0);
    // The numbers card's own words for it ("out of 319"), so the two cards agree.
    const outOf = /^out of \d+/.test(num('days')?.quip || '') ? num('days').quip : `out of ${counted}`;
    cards.push({ id: 'days', label: 'Every single day', active, outOfDays: outOf, months: blocks, legend: legendOf(review.days).slice(0, 8) });
  }
  const arc = review?.arc;
  if (arc?.line && arc.w && arc.h) {
    const highs = [...(arc.highs || [])].sort((a, b) => a.y - b.y).slice(0, 3).sort((a, b) => a.x - b.x);
    const lows = [...(arc.lows || [])].sort((a, b) => b.y - a.y).slice(0, 2).sort((a, b) => a.x - b.x);
    cards.push({
      id: 'arc', label: 'The shape of the year', w: arc.w, h: arc.h, line: arc.line, area: arc.area || '', peak: String(arc.peak || ''),
      months: Array.isArray(arc.months) ? arc.months.map((/** @type {any} */ m) => ({ label: String(m.label), x: Number(m.x) })) : [],
      highs: highs.map((h) => ({ x: h.x, y: h.y, stamp: String(h.stamp || ''), title: String(h.title || ''), date: String(h.date || '') })),
      lows: lows.map((l) => ({ x: l.x, y: l.y, title: String(l.title || ''), date: String(l.date || '') })),
    });
  }
  const awards = Array.isArray(review?.awards) ? review.awards : [];
  const award = (/** @type {string} */ stamp) => awards.find((/** @type {any} */ a) => a?.stamp === stamp);
  const clockFace = review?.clock;
  if (Array.isArray(clockFace?.hours) && clockFace.hours.length === 24) {
    const early = award('ALARM CLOCK'), fav = award('FAVOURITE DAY');
    cards.push({
      id: 'clock', label: 'Go-to time', hours: clockFace.hours.map(Number),
      band: { label: String(clockFace.band?.label || ''), pct: Number(clockFace.band?.pct) || 0 },
      earliest: early ? { value: String(early.value || ''), sub: clip(early.sub, 44) } : null,
      favourite: fav ? { title: String(fav.title || ''), value: String(fav.value || '') } : null,
    });
  }
  const races = review?.races;
  const tickets = pickTickets(races?.tickets || [], 5) // the races scene shows five;
  if (tickets.length || races?.parkrun) {
    cards.push({
      id: 'races', label: 'Race day',
      count: num('races')?.display || String((races?.tickets || []).length), quip: num('races')?.quip || '',
      tickets: tickets.map((t) => ({ title: clip(t.title, 34), value: String(t.value || ''), unit: String(t.unit || ''), date: String(t.date || ''), pb: !!t.pb, stamp: String(t.stamp || ''), ink: inkOf(t.typeClass) })),
      more: Math.max(0, (races?.tickets || []).length - tickets.length),
      parkrun: races?.parkrun ? { count: Number(races.parkrun.count) || 0, best: String(races.parkrun.best || ''), courses: Number(races.parkrun.courses) || 0 } : null,
    });
  }
  // The regulars (the page's chapter 06): Hyrox on its own card when there was more than
  // one; parkrun, the club, the streak and the repeat races together on the next.
  const series = Array.isArray(review?.series) ? review.series : [];
  const hy = series.find((/** @type {any} */ x) => x?.kind === 'hyrox');
  if (hy && Array.isArray(hy.lanes) && hy.lanes.length >= 2) {
    const secs = (/** @type {string} */ t) => String(t || '').split(':').reduce((a, v) => a * 60 + (Number(v) || 0), 0) || Infinity;
    // Fastest per division (a doubles time is not a solo one); one division, just FASTEST.
    const div = (/** @type {any} */ l) => String(l.division || 'Solo');
    /** @type {Map<string, number>} */
    const quickest = new Map();
    hy.lanes.forEach((/** @type {any} */ l, /** @type {number} */ i) => { const q = quickest.get(div(l)); if (q === undefined || secs(l.time) < secs(hy.lanes[q].time)) quickest.set(div(l), i); });
    const tag = (/** @type {number} */ i) => (quickest.get(div(hy.lanes[i])) !== i ? '' : quickest.size > 1 ? `FASTEST ${div(hy.lanes[i]).toUpperCase()}` : 'FASTEST');
    cards.push({
      id: 'hyrox', label: 'Hyrox', count: Number(hy.count) || hy.lanes.length, blurb: String(hy.blurb || ''),
      lanes: hy.lanes.slice(0, 6).map((/** @type {any} */ l, /** @type {number} */ i) => ({
        title: clip(String(l.title || '').replace(/^Hyrox /, ''), 24), sub: clip(l.sub, 30), date: String(l.date || ''), time: String(l.time || ''), width: Number(l.width) || 0, fastest: tag(i),
        segs: (l.segs || []).map((/** @type {any} */ g) => ({ isRun: !!g.isRun, left: Number(g.left) || 0, w: Number(g.w) || 0 })),
      })),
      stations: (hy.stations || []).slice(0, 8).map((/** @type {any} */ x) => ({ label: String(x.label || ''), time: String(x.time || ''), where: String(x.where || '') })),
      best: [...quickest.entries()].map(([d, i]) => ({ division: d, title: String(hy.lanes[i].title || ''), time: String(hy.lanes[i].time || '') })),
    });
  }
  const pk = series.find((/** @type {any} */ x) => x?.kind === 'parkrun');
  const club = series.find((/** @type {any} */ x) => x?.kind === 'club');
  const streak = series.find((/** @type {any} */ x) => x?.kind === 'streak');
  const repeats = series.filter((/** @type {any} */ x) => x?.kind === 'run' && Number(x.count) >= 2);
  if (pk || club || streak || repeats.length) {
    const month = streak?.months?.[0];
    cards.push({
      id: 'regulars', label: 'The regulars',
      parkrun: pk ? { count: Number(pk.count) || 0, best: String(pk.best || ''), bestWhen: String(pk.bestWhen || ''), avg: String(pk.avg || ''),
        courses: (pk.courses || []).length, home: String(pk.courses?.[0]?.name || ''),
        dots: (pk.dots || []).map((/** @type {any} */ d) => ({ left: Number(d.left) || 0, bottom: Number(d.bottom) || 0, best: !!d.best, pb: !!d.pb, off: !!d.off })) } : null,
      club: club ? { name: clip(club.name, 34), count: Number(club.count) || 0, weeks: (club.weeks || []).map((/** @type {any} */ w) => !!w.on),
        stats: (club.stats || []).slice(0, 3).map((/** @type {any} */ x) => ({ label: String(x.label || ''), value: String(x.value || '') })) } : null,
      streak: streak && month ? { name: clip(streak.name, 30), label: String(streak.streak?.label || ''), month: String(month.label || ''), lead: (month.lead || []).length,
        cells: (month.cells || []).map((/** @type {any} */ c) => ({ d: Number(c.d) || 0, done: !!c.done })), blurb: clip(streak.blurb, 60) } : null,
      races: repeats.slice(0, 3).map((/** @type {any} */ x) => ({ name: clip(x.name, 28), count: Number(x.count) || 0 })),
    });
  }
  const pbs = review?.pbs;
  if (pbs && Number(pbs.total) > 0) {
    cards.push({
      id: 'pbs', label: 'Personal bests', total: String(num('pbs')?.display || pbs.total), quip: String(num('pbs')?.quip || ''),
      bestMonth: String(pbs.bestMonth || ''),
      biggest: pbs.biggest ? { name: String(pbs.biggest.name), metric: String(pbs.biggest.metric || ''), from: String(pbs.biggest.from), to: String(pbs.biggest.to), pct: String(pbs.biggest.pct || '') } : null,
      lines: pickProgressions(pbs.featured).map((f) => ({ name: String(f.name), metric: String(f.metric || ''), from: String(f.from), to: String(f.to), change: String(f.change || ''), d: String(f.d), w: Number(f.w), h: Number(f.h), dots: (f.dots || []).map((/** @type {any} */ p) => ({ x: Number(p.x), y: Number(p.y) })) })),
    });
  }
  const bars = review?.days ? legendOf(review.days).slice(0, 6) : [];
  if (bars.length >= 2) cards.push({ id: 'mix', label: 'The mix', bars: bars.map((b) => ({ label: b.label, ink: b.ink, n: b.n })) });
  if (awards.length) {
    const ordered = [...AWARD_ORDER.map((s) => awards.find((a) => a.stamp === s)).filter(Boolean), ...awards.filter((a) => !AWARD_ORDER.includes(a.stamp))];
    cards.push({ id: 'awards', label: 'The awards', awards: ordered.slice(0, 4).map((a) => ({ stamp: String(a.stamp || ''), title: clip(a.title, 34), value: String(a.value || ''), sub: clip(a.sub, 44) })) });
  }
  const off = review?.offClock;
  if (off && (off.numbers?.length || off.saw?.length)) {
    cards.push({ id: 'offclock', label: 'Off the clock', numbers: off.numbers || [], saw: off.saw || [], notables: off.notables || [] });
  }
  cards.push({
    id: 'next', label: 'Next issue', nextYear: Number(review?.nextYear) || year + 1,
    upcoming: (review?.upcoming || []).slice(0, 4).map((/** @type {any} */ u) => ({ title: String(u.title || ''), date: String(u.date || '') })),
  });
  const outOf = cards.length;
  return { year, href, link, path: pagePath, cards: cards.map((c, i) => ({ ...c, n: i + 1, outOf })) };
}

// ---------------------------------------------------------------------------
// The year's OG card, with the review's numbers

/**
 * The year roundup's OG model with the review in place of the year file: its totals,
 * every day on the heatmap, and the cover photos as the background. Leaves the model
 * alone when the review has nothing.
 * @param {any} model  roundupOgModel's output for a year
 * @param {any} review buildYearReview's output
 */
export function withYearReview(model, review) {
  if (!review || !Array.isArray(review.numbers) || !review.numbers.length) return model;
  const byKey = new Map(review.numbers.map((/** @type {any} */ n) => [n.key, n]));
  const totals = ['sessions', 'hours', 'km', 'pbs'].map((k) => byKey.get(k)).filter(Boolean)
    .map((/** @type {any} */ n) => ({ value: String(n.display), unit: n.unit && n.unit.length <= 3 ? n.unit : '', label: n.label }));
  // Every day of the year on the heatmap: a session is a full square, a race the same.
  const cells = (review.days?.cols || []).flatMap((/** @type {any} */ c) => c?.cells || []);
  /** @type {{ level: number, dow: number, col: number, label: string }[]} */
  const days = [];
  /** @type {{ col: number, label: string }[]} */
  const months = [];
  let lastMonth = -1;
  cells.forEach((/** @type {any} */ c, i) => {
    if (!c || c.blank) return;
    const col = Math.floor(i / 7);
    const d = new Date(Date.UTC(review.year, 0, 1 + days.length));
    if (d.getUTCMonth() !== lastMonth) { months.push({ col, label: MON[d.getUTCMonth()].toUpperCase() }); lastMonth = d.getUTCMonth(); }
    days.push({ level: c.typeClass ? (c.race ? 4 : 3) : 0, dow: i % 7, col, label: '' });
  });
  const photos = (model.photos && model.photos.length) ? model.photos
    : (review.cover?.photos || []).map((/** @type {any} */ p) => p?.url).filter((/** @type {string} */ u) => /^https:\/\//.test(u || '')).slice(0, 3);
  return {
    ...model,
    totals,
    calendar: days.length ? { type: 'year', days, months } : model.calendar,
    photos,
  };
}

/**
 * The year reviews for the build, keyed by roundup key: the same storyContext and options
 * the roundup view task uses (tasks/fitness-roundup-views.mjs).
 * @param {any} g  Skier globals
 * @param {any[]} yearFiles  the year roundup files
 * @returns {Map<string, any>}
 */
export function yearReviewsFor(g, yearFiles) {
  /** @type {Map<string, any>} */
  const out = new Map();
  if (!yearFiles.length) return out;
  const index = g.fitnessIndex || {};
  const story = storyContext({
    files: Array.isArray(g.fitnessActivities) ? g.fitnessActivities : [],
    entries: Array.isArray(index.activities) ? index.activities : [],
    past: Array.isArray(g.fitnessEvents?.past) ? g.fitnessEvents.past : [],
    roundupFiles: Array.isArray(g.fitnessRoundups) ? g.fitnessRoundups : [],
    showPhotos: Boolean(index.profile?.showPhotoGallery),
  });
  const upcoming = Array.isArray(g.fitnessEvents?.events) ? g.fitnessEvents.events : [];
  for (const f of yearFiles) out.set(f.key, buildYearReview(f, story, { upcoming, period: g.lifePeriods?.[f.key], shelf: g.lifeIndex?.sections?.reading?.shelf || [] }));
  return out;
}

// ---------------------------------------------------------------------------
// Rendering

/** @param {string} p */
async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

/**
 * A photo as a data URI small enough to embed (640 px on the long side, JPEG).
 * @param {string} url @param {string} photoDir @param {{ fetchImpl?: typeof fetch, offline?: boolean }} o
 */
async function photoData(url, photoDir, o) {
  const sharp = await getSharp();
  const buf = await loadPhoto(url, photoDir, o);
  const jpg = await sharp(buf).rotate().resize(720, 720, { fit: 'inside', withoutEnlargement: true }).modulate({ saturation: 0.92 }).jpeg({ quality: 82 }).toBuffer();
  return `data:image/jpeg;base64,${jpg.toString('base64')}`;
}

/**
 * The deck with its photos embedded: Chrome never fetches. A photo that will not load is ''.
 * @param {any} deck @param {string} photoDir @param {{ fetchImpl?: typeof fetch, offline?: boolean }} o @param {any} logger
 */
async function embedPhotos(deck, photoDir, o, logger) {
  /** @type {Map<string, Promise<string>>} */
  const seen = new Map();
  const data = (/** @type {string} */ url) => {
    if (!url) return Promise.resolve('');
    if (!seen.has(url)) seen.set(url, photoData(url, photoDir, o).catch((e) => { logger.debug(`year deck: photo unavailable (${errMsg(e)})`); return ''; }));
    return /** @type {Promise<string>} */ (seen.get(url));
  };
  const cards = [];
  for (const c of deck.cards) {
    if (c.id === 'cover') cards.push({ ...c, photos: await Promise.all((c.photos || []).map(async (/** @type {any} */ p) => ({ ...p, url: await data(p.url) }))) });
    else if (c.id === 'start') cards.push({ ...c, first: c.first && { ...c.first, photo: await data(c.first.photo) }, last: c.last && { ...c.last, photo: await data(c.last.photo) } });
    else cards.push(c);
  }
  return { ...deck, cards };
}

/** @type {Promise<string> | null} */
let chromeOnce = null;

/**
 * @typedef {{ n: number, id: string, label: string, url: string, file: string, w: number, h: number }} DeckCard
 * @typedef {{ reel: { url: string, file: string, seconds: number, poster: string }, story: { url: string, file: string, seconds: number, part: number }[] }} DeckVideo
 * @typedef {{ key: string, year: number, link: string, href: string, title: string, cards: DeckCard[], count: number, video: DeckVideo | null }} YearDeck
 */

/**
 * Render one year's reel: the cards, the Reel cut and the Story parts.
 * @param {any} review @param {{ key: string, url?: string, siteUrl?: string, outDir?: string, cacheDir?: string, urlBase?: string,
 *   logger?: any, fetchImpl?: typeof fetch, offline?: boolean, chrome?: string, serveUrl?: string,
 *   render?: typeof import('./fitness-year-reel.mjs').renderReel }} opts
 * @returns {Promise<YearDeck & { rendered: number, cached: number }>}
 */
export async function renderYearDeck(review, opts) {
  const logger = opts.logger || silentLogger;
  const outDir = opts.outDir || 'public/personal/life/share';
  const cacheDir = opts.cacheDir || '.cache/og';
  const urlBase = (opts.urlBase || '/life/share').replace(/\/+$/, '');
  const model = yearDeckModel(review, { url: opts.url, siteUrl: opts.siteUrl });
  const relDir = path.posix.join('roundup', opts.key);
  const cache = path.join(cacheDir, relDir);
  const out = path.join(outDir, relDir);
  const base = { key: opts.key, year: model.year, link: model.link, href: model.href, title: `${model.year} in review` };
  try {
    const deck = await embedPhotos(model, path.join(cacheDir, 'photos'), opts, logger);
    await fs.mkdir(cache, { recursive: true });
    await fs.writeFile(path.join(cache, 'deck.json'), JSON.stringify(deck));
    const hash = sha([DECK_VERSION, await (await import('./fitness-year-reel.mjs')).reelSourceHash(), JSON.stringify(deck)].join('\n'));
    /** @type {{ cards: { name: string, n: number, id: string }[], reel: { name: string, seconds: number }, story: { name: string, seconds: number, part: number }[] } | null} */
    let made = null;
    let hit = false;
    try {
      if ((await fs.readFile(path.join(cache, 'reel.sha1'), 'utf8')).trim() === hash) {
        made = JSON.parse(await fs.readFile(path.join(cache, 'reel.json'), 'utf8'));
        for (const f of [...(made?.cards || []), made?.reel, ...(made?.story || [])]) await fs.access(path.join(cache, /** @type {any} */ (f).name));
        hit = true;
      }
    } catch { hit = false; }
    if (!hit) {
      const reel = await import('./fitness-year-reel.mjs');
      const chrome = opts.chrome ?? await (chromeOnce ??= reel.ensureChrome(logger).catch((e) => { chromeOnce = null; throw e; }));
      const serveUrl = opts.serveUrl ?? await reel.bundleReel();
      for (const f of await fs.readdir(cache)) if (/^(story-\d+\.(png|mp4)|reel\.(mp4|json|sha1))$/.test(f)) await fs.rm(path.join(cache, f));
      const r = await (opts.render || reel.renderReel)({ deck, outDir: cache, chrome, serveUrl, logger });
      made = {
        cards: r.cards.map((c) => ({ name: path.basename(c.path), n: c.n, id: c.id })),
        reel: { name: path.basename(r.reel.path), seconds: r.reel.seconds },
        story: r.story.map((x) => ({ name: path.basename(x.path), seconds: x.seconds, part: x.part })),
      };
      await fs.writeFile(path.join(cache, 'reel.json'), JSON.stringify(made));
      await fs.writeFile(path.join(cache, 'reel.sha1'), hash);
    }
    const m = /** @type {NonNullable<typeof made>} */ (made);
    await fs.mkdir(out, { recursive: true });
    for (const f of [...m.cards, m.reel, ...m.story]) await fs.copyFile(path.join(cache, f.name), path.join(out, f.name));
    const label = new Map(deck.cards.map((/** @type {any} */ c) => [c.id, c.label]));
    /** @type {DeckCard[]} */
    const cards = m.cards.map((c) => ({ n: c.n, id: c.id, label: label.get(c.id) || c.id, url: `${urlBase}/${relDir}/${c.name}`, file: `${opts.key}-${String(c.n).padStart(2, '0')}-${c.id}.png`, w: 1080, h: 1920 }));
    const video = cards.length ? {
      reel: { url: `${urlBase}/${relDir}/${m.reel.name}`, file: `${opts.key}-reel.mp4`, seconds: Math.round(m.reel.seconds), poster: cards[0].url },
      story: m.story.map((x) => ({ url: `${urlBase}/${relDir}/${x.name}`, file: `${opts.key}-story-${x.part}.mp4`, seconds: Math.round(x.seconds), part: x.part })),
    } : null;
    return { ...base, cards, count: cards.length, video, rendered: hit ? 0 : cards.length, cached: hit ? cards.length : 0 };
  } catch (e) {
    logger.warn(`Year deck ${opts.key}: render failed: ${errMsg(e)}`);
    return { ...base, cards: [], count: 0, video: null, rendered: 0, cached: 0 };
  }
}
