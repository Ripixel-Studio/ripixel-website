// @ts-check
/**
 * On last year: the year's standout gains over the one before, for a tile on the year
 * page (chapter 01) and a scene in the reel. Not a +/- on every number: only the changes
 * worth shouting about, spread across the sports (James, 2026-12-15). The year before may
 * be a partial one (records began on 2 Apr 2025); that is fine by him.
 *
 *   yearStats   a year's sessions → totals and per-sport sessions, hours and km
 *   onLastYear  two years' stats → the gains, strongest first, at most one per sport
 *   phrase      one gain in words: "+124%", "more time running", "86 h → 193 h"
 */
import { tagOf, TAGS } from './fitness-theme.mjs';

/** @param {unknown} v */
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const g = (/** @type {number} */ n) => Math.round(n).toLocaleString('en-GB');

/**
 * @typedef {{ sessions: number, hours: number, km: number }} Part
 * @typedef {{ total: Part & { tonnes: number, days: number, pbs: number, races: number }, byTag: Record<string, Part> }} Stats
 */

/**
 * @param {{ e: any, t: number }[]} list  the year's sessions
 * @param {{ pbs?: number }} [extra]  counts made elsewhere (the PB count)
 * @returns {Stats}
 */
export function yearStats(list, extra = {}) {
  /** @type {Record<string, Part>} */
  const byTag = {};
  const days = new Set();
  let secs = 0, metres = 0, kg = 0, races = 0;
  for (const x of list) {
    const tag = tagOf(x.e).tag || 'other';
    const p = (byTag[tag] ||= { sessions: 0, hours: 0, km: 0 });
    const s = num(x.e.durationSeconds), m = num(x.e.distanceMeters);
    p.sessions += 1; p.hours += s / 3600; p.km += m / 1000;
    secs += s; metres += m; kg += num(x.e.totalWeightKg);
    if (x.e.isRace) races += 1;
    days.add(new Date(x.t).toISOString().slice(0, 10));
  }
  return { total: { sessions: list.length, hours: secs / 3600, km: metres / 1000, tonnes: kg / 1000, days: days.size, pbs: num(extra.pbs), races }, byTag };
}

/** How the time on each sport reads: "more time running", "more time on Pilates". */
const VERB = /** @type {Record<string, string>} */ ({
  run: 'running', ride: 'riding', spin: 'spinning', hybrid: 'on hybrid', class: 'in classes', strength: 'lifting',
  pilates: 'on Pilates', yoga: 'on yoga', walk: 'walking', swim: 'swimming', other: 'on everything else',
});
const label = (/** @type {string} */ tag) => (tag === 'class' ? 'class' : /** @type {any} */ (TAGS)[tag]?.label?.toLowerCase().replace('pilates', 'Pilates') || tag);
/** The whole year's metrics: their words and units. */
// No whole-year distance: indoor bikes logged km in 2025 and none in 2026, so it misleads.
const TOTAL = /** @type {Record<string, { noun: string, unit: string }>} */ ({
  sessions: { noun: 'sessions', unit: '' }, hours: { noun: 'time training', unit: 'h' },
  tonnes: { noun: 'weight lifted', unit: 't' }, days: { noun: 'days moving', unit: '' }, pbs: { noun: 'PBs', unit: '' }, races: { noun: 'races', unit: '' },
});
/** A gain's size in hours-ish, so a big ratio on a small base does not outrank a solid gain. */
const SIZE = /** @type {Record<string, number>} */ ({ sessions: 0.75, hours: 1, km: 0.1, tonnes: 0.05, days: 0.5, pbs: 0.1, races: 1 });
/** A gain has to be this big to count: at least 25% and at least this much. */
const FLOOR = /** @type {Record<string, number>} */ ({ sessions: 5, hours: 5, km: 50, tonnes: 5, days: 10, pbs: 10, races: 2 });

/**
 * One gain in words. Distance reads as the km gained; time and counts as a percentage
 * under 2× and a multiple from 2×.
 * @param {string} metric  sessions | hours | km | tonnes | days | pbs | races
 * @param {string} tag  the sport, or '' for the whole year
 * @param {number} prev @param {number} cur @param {number} prevYear
 * @returns {{ big: string, what: string, detail: string }}
 */
export function phrase(metric, tag, prev, cur, prevYear) {
  const r = cur / prev;
  const unit = metric === 'hours' ? 'h' : metric === 'km' ? 'km' : tag ? '' : TOTAL[metric]?.unit || '';
  const v = (/** @type {number} */ n) => `${g(n)}${unit ? ` ${unit}` : ''}`;
  const detail = `${v(prev)} → ${v(cur)}`;
  if (metric === 'km') return { big: `+${g(cur - prev)} km`, what: tag ? `more ${VERB[tag] || label(tag)}` : 'more distance', detail };
  const many = r >= 2;
  const big = r >= 5 ? `${Math.floor(r)}×` : many ? `${(Math.floor(r * 10) / 10).toFixed(1).replace(/\.0$/, '')}×` : `+${Math.round((r - 1) * 100)}%`;
  let what;
  if (metric === 'hours' && tag) what = `${many ? 'as much' : 'more'} time ${VERB[tag] || label(tag)}`;
  else if (metric === 'sessions' && tag) what = `${many ? 'as many' : 'more'} ${label(tag)} sessions`;
  else {
    const noun = TOTAL[metric]?.noun || metric;
    what = many ? `as ${/time|weight|distance/.test(noun) ? 'much' : 'many'} ${noun}` : `more ${noun}`;
  }
  void prevYear;
  return { big, what, detail };
}

/**
 * The year's standout gains over the year before: up 25% or more and past a floor, at
 * most one per sport and one for the whole year, strongest first, six at most. A gain is
 * scored by the log of its ratio (capped at 4×) plus the log of its size, so running's +329 km is not
 * crowded out by yoga's 1 → 15; distance gets a nudge over time (it says more). A sport
 * done fewer than 3 times the year before reads as new ("137 Pilates sessions, just 1 in
 * 2025"). No year before (fewer than 20 sessions in it): null.
 * @param {Stats} cur @param {Stats} prev @param {number} prevYear
 * @returns {{ year: number, items: { tag: string, metric: string, big: string, what: string, detail: string, score: number }[] } | null}
 */
export function onLastYear(cur, prev, prevYear) {
  if (!prev || prev.total.sessions < 20) return null;
  /** @type {{ tag: string, metric: string, big: string, what: string, detail: string, score: number }[]} */
  const all = [];
  const consider = (/** @type {string} */ tag, /** @type {string} */ metric, /** @type {number} */ p, /** @type {number} */ c) => {
    if (!(p > 0) || c - p < (FLOOR[metric] ?? 0) || c / p < 1.25) return;
    if (metric === 'km' && c < 50) return;
    all.push({ tag, metric, ...phrase(metric, tag, p, c, prevYear), score: (Math.log2(Math.min(4, c / p)) + Math.log10(Math.max(1, (c - p) * (SIZE[metric] ?? 1)))) * (metric === 'km' ? 1.1 : 1) });
  };
  for (const [tag, c] of Object.entries(cur.byTag)) {
    const p = prev.byTag[tag] || { sessions: 0, hours: 0, km: 0 };
    if (p.sessions < 3 && c.sessions >= 10) {
      all.push({ tag, metric: 'new', big: g(c.sessions), what: `${label(tag)} sessions`, detail: p.sessions ? `just ${p.sessions} in ${prevYear}` : `none in ${prevYear}`, score: 2 + Math.log10(Math.max(1, c.hours)) });
      continue;
    }
    consider(tag, 'hours', p.hours, c.hours);
    if (['run', 'ride', 'walk'].includes(tag)) consider(tag, 'km', p.km, c.km);
    consider(tag, 'sessions', p.sessions, c.sessions);
  }
  for (const m of Object.keys(TOTAL)) consider('', m, /** @type {any} */ (prev.total)[m], /** @type {any} */ (cur.total)[m]);
  all.sort((a, b) => b.score - a.score);
  const seen = new Set();
  let whole = 0;
  const items = all.filter((x) => {
    if (x.tag) { if (seen.has(x.tag)) return false; seen.add(x.tag); return true; }
    return whole++ < 1;
  }).slice(0, 6).map((x) => ({ ...x, n: Number(x.big.replace(/[^\d.]/g, '')) || 0, typeClass: x.tag ? `fit-type--${x.tag}` : '' }));
  return items.length ? { year: prevYear, items } : null;
}
