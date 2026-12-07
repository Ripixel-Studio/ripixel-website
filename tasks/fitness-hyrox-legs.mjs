// @ts-check
/**
 * A Hyrox race, leg by leg: the heart rate across the race with every run and station
 * laid over it (the way a class page lays its zones under the line), then one card per
 * run and station — its picture when there is one, its time against the PB that stood
 * before the race, its effective pace (runs), where it ranks in his races in the
 * division, its own heart-rate trace and a few lines on how it went.
 *
 * Heart rate comes from the export's `race.hrTrace` (FitGlue siteexport: the mean HR of
 * each 5 s from the session start, read from the full record stream). Older exports
 * without it fall back to the 120-bucket `series`, which is coarse but still lines up.
 *
 * Pictures are his: personal/assets/images/hyrox-legs/<activity slug>/<leg key>.<ext>
 * (run_1 … run_8, skierg, sled_push, sled_pull, burpee_broad_jump, rowing,
 * farmers_carry, sandbag_lunges, wall_balls), served at /hyrox-legs/<slug>/<file>.
 */
import fs from 'node:fs';
import path from 'node:path';
import { lineChart } from './chart-axes.mjs';
import { zoneOf, ZONE_NAMES } from './fitness-activity-kinds.mjs';
import { clock, deltaClock, shortEvent } from './fitness-hyrox.mjs';

export const LEG_PHOTO_DIR = 'personal/assets/images/hyrox-legs';
export const LEG_PHOTO_URL = '/hyrox-legs';
const PHOTO_EXT = /\.(jpe?g|png|webp)$/i;

/** Station abbreviations for the chart's band labels. */
const SHORT = /** @type {Record<string, string>} */ ({
  skierg: 'SKI', sled_push: 'PUSH', sled_pull: 'PULL', burpee_broad_jump: 'BBJ', rowing: 'ROW',
  farmers_carry: 'FC', sandbag_lunges: 'LNG', wall_balls: 'WB',
});

/** @param {unknown} v */
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** @param {number} v */
const pc = (v) => Math.round(v * 100) / 100;

/**
 * The race's heart rate on an even grid: `bpm[i]` is the mean of [i·step, (i+1)·step)
 * seconds from the session start, null where there is no reading.
 * @typedef {{ step: number, bpm: (number|null)[], seconds: number, fine: boolean }} Trace
 */

/**
 * @param {any} race  the export's race
 * @param {any} series  the export's series (fallback)
 * @returns {Trace|null}
 */
export function raceTrace(race, series) {
  const t = race?.hrTrace;
  if (t && num(t.stepSeconds) > 0 && Array.isArray(t.bpm) && t.bpm.some((b) => num(b) > 0)) {
    return { step: t.stepSeconds, bpm: t.bpm.map((b) => (num(b) > 0 ? b : null)), seconds: t.bpm.length * t.stepSeconds, fine: true };
  }
  const hr = Array.isArray(series?.heartRate) ? series.heartRate : null;
  const el = Array.isArray(series?.elapsedS) ? series.elapsedS : null;
  if (!hr || !el || hr.length < 2 || el.length !== hr.length) return null;
  // Resample the bucket centres onto a 15 s grid (nearest earlier bucket with a reading).
  const step = 15;
  const end = num(el[el.length - 1]);
  if (end <= 0) return null;
  const n = Math.ceil(end / step);
  /** @type {(number|null)[]} */
  const bpm = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const at = i * step + step / 2;
    while (j + 1 < el.length && num(el[j + 1]) <= at) j++;
    const a = num(hr[j]);
    const b = num(hr[j + 1]);
    const ta = num(el[j]);
    const tb = num(el[j + 1]);
    bpm.push(a > 0 && b > 0 && tb > ta ? Math.round(a + ((b - a) * Math.min(1, Math.max(0, (at - ta) / (tb - ta))))) : a > 0 ? a : null);
  }
  return bpm.some((b) => b) ? { step, bpm, seconds: n * step, fine: false } : null;
}

/** The trace's readings in [from, to) seconds. @param {Trace} trace @param {number} from @param {number} to */
function legWindow(trace, from, to) {
  const a = Math.max(0, Math.floor(from / trace.step));
  const b = Math.min(trace.bpm.length, Math.ceil(to / trace.step));
  return trace.bpm.slice(a, b);
}

/**
 * The race heart chart: the line, one band per run and station under it, labelled.
 * @param {any} race
 * @param {Trace|null} trace
 */
export function raceHeart(race, trace) {
  if (!trace) return null;
  // The chart runs to the end of the last segment (or the trace, if it is longer).
  const segs = Array.isArray(race?.segments) ? race.segments : [];
  const last = segs[segs.length - 1];
  const raceEnd = last ? num(last.startOffsetSeconds) + num(last.durationSeconds) : 0;
  const seconds = Math.max(trace.seconds, raceEnd);
  const n = Math.ceil(seconds / trace.step);
  const values = Array.from({ length: n }, (_, i) => trace.bpm[i] ?? null);
  const chart = lineChart(values, { label: 'Heart rate', unit: 'bpm', h: 200, x: { kind: 'clock', seconds } });
  if (!chart) return null;
  const bands = segs
    .filter((s) => num(s.durationSeconds) > 0)
    .map((s) => {
      const x = (num(s.startOffsetSeconds) / seconds) * 100;
      const w = (num(s.durationSeconds) / seconds) * 100;
      const short = s.isRun ? String(s.key).replace('run_', 'R') : SHORT[s.key] || 'STN';
      return {
        x: pc(x), w: pc(w), mid: pc(x + w / 2), isRun: !!s.isRun, short,
        // Run labels only where there is room; every station is labelled.
        showLabel: !s.isRun || w > 3.2,
        title: [`${s.label} ${clock(s.durationSeconds)}`, num(s.avgHr) > 0 ? `avg ${Math.round(s.avgHr)} bpm, max ${Math.round(s.maxHr)} bpm` : ''].filter(Boolean).join(' · '),
      };
    });
  return {
    chart, bands,
    note: trace.fine ? '' : 'Heart rate here is the activity\'s coarse 2-minute-ish series; a re-export adds the 5-second trace.',
    approx: !!race?.startsEstimated,
  };
}

/** "1st" / "2nd" / "3rd" / "4th". @param {number} n */
function ordinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] || 'th';
  return `${n}${s}`;
}

/**
 * The leg's own HR trace, on a y range shared by every leg of the race so the cards
 * compare at a glance, over bands coloured by the zone each reading was in.
 * @param {(number|null)[]} vals
 * @param {number} lo
 * @param {number} hi
 * @param {number} maxHr
 */
function legSpark(vals, lo, hi, maxHr) {
  const n = vals.length;
  if (n < 2 || !(hi > lo)) return null;
  const W = 100, H = 40;
  const x = (/** @type {number} */ i) => pc((i / (n - 1)) * W);
  const y = (/** @type {number} */ v) => pc(H - ((v - lo) / (hi - lo)) * H);
  const parts = [];
  let pen = false;
  for (let i = 0; i < n; i++) {
    const v = vals[i];
    if (v == null) { pen = false; continue; }
    parts.push(`${pen ? 'L' : 'M'}${x(i)},${y(v)}`);
    pen = true;
  }
  /** @type {{ x: number, w: number, zone: number }[]} */
  const bands = [];
  let lastZ = -2;
  for (let i = 0; i < n; i++) {
    const z = vals[i] == null ? -1 : zoneOf(vals[i], maxHr);
    if (z < 0) { lastZ = -2; continue; }
    const from = Math.max(0, (i - 0.5) / (n - 1)) * W;
    const to = Math.min(1, (i + 0.5) / (n - 1)) * W;
    const prev = bands[bands.length - 1];
    if (prev && lastZ === z) prev.w = pc(to - prev.x);
    else bands.push({ x: pc(from), w: pc(to - from), zone: z });
    lastZ = z;
  }
  return parts.length ? { d: parts.join(' '), bands, w: W, h: H } : null;
}

/**
 * Per-leg pictures for one race from LEG_PHOTO_DIR/<slug>/: leg key → URL.
 * @param {string} slug
 * @param {string} [root]  repo root (tests)
 * @returns {Record<string, string>}
 */
export function legPhotos(slug, root = process.cwd()) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!/^[\w-]+$/.test(String(slug))) return out;
  let files = [];
  try {
    files = fs.readdirSync(path.join(root, LEG_PHOTO_DIR, slug));
  } catch {
    return out;
  }
  for (const f of files.sort()) {
    if (!PHOTO_EXT.test(f)) continue;
    const key = f.replace(PHOTO_EXT, '');
    if (/^[a-z_0-9]+$/.test(key) && !out[key]) out[key] = `${LEG_PHOTO_URL}/${slug}/${f}`;
  }
  return out;
}

/**
 * Every run and station as a card.
 * @param {{
 *   race: any, rows: any[], standing: any, counts: boolean, trace: Trace|null, maxHr: number,
 *   photos?: Record<string, string>, ranks?: Record<string, { pos: number, of: number }>, divisionLabel: string,
 *   whereOf?: (slug: string) => string,
 * }} ctx  `rows` are buildRaceView's rows (time, deltas, pace); `ranks` where each leg sits
 *   among his races in the division up to this one; `whereOf` names the race a PB came from.
 */
export function raceLegs(ctx) {
  const { race, rows, standing, counts, trace, maxHr } = ctx;
  const segs = Array.isArray(race?.segments) ? race.segments : [];
  const before = standing?.before ?? {};
  const photos = ctx.photos ?? {};
  const ranks = ctx.ranks ?? {};

  const legVals = segs.map((s) => (trace ? legWindow(trace, num(s.startOffsetSeconds), num(s.startOffsetSeconds) + num(s.durationSeconds)) : []));
  const all = legVals.flat().filter((v) => v != null);
  const lo = all.length ? Math.floor((Math.min(...all) - 4) / 10) * 10 : 0;
  const hi = all.length ? Math.ceil((Math.max(...all) + 2) / 10) * 10 : 0;

  // Within the race: the quickest and slowest run, the hardest leg by average HR.
  const runs = segs.filter((s) => s.isRun && num(s.durationSeconds) > 0);
  const quickRun = runs.length > 2 ? runs.reduce((a, b) => (b.durationSeconds < a.durationSeconds ? b : a)) : null;
  const slowRun = runs.length > 2 ? runs.reduce((a, b) => (b.durationSeconds > a.durationSeconds ? b : a)) : null;
  const hrSegs = segs.filter((s) => num(s.avgHr) > 0);
  const hardest = hrSegs.length > 2 ? hrSegs.reduce((a, b) => (b.avgHr > a.avgHr ? b : a)) : null;
  const peak = hrSegs.length > 2 ? hrSegs.reduce((a, b) => (b.maxHr > a.maxHr ? b : a)) : null;

  let runNo = 0, stnNo = 0;
  return segs.map((s, i) => {
    const row = rows[i] ?? {};
    const vals = legVals[i];
    const readings = /** @type {number[]} */ (vals.filter((v) => v != null));
    const avg = num(s.avgHr) > 0 ? Math.round(s.avgHr) : readings.length ? Math.round(readings.reduce((t, v) => t + v, 0) / readings.length) : 0;
    const max = num(s.maxHr) > 0 ? Math.round(s.maxHr) : readings.length ? Math.max(...readings) : 0;
    const hot = readings.length ? Math.round((readings.filter((v) => zoneOf(v, maxHr) >= 4).length / readings.length) * 100) : 0;
    const zone = avg > 0 ? zoneOf(avg, maxHr) : -1;
    const pb = before[s.key];
    const rank = ranks[s.key];
    const no = s.isRun ? ++runNo : ++stnNo;

    // The words. A run leads with its effective pace (laps differ by venue, so the clock
    // alone flatters a short lap), then the clock against the PB; a station is its clock.
    const words = [];
    if (row.pace) {
      const by = row.paceDelta.replace(/^[+−±]/, '');
      if (row.isPacePB) words.push(`Pace PB: ${row.pace} effective, ${by} quicker than the best before.`);
      else if (row.paceTone === 'loss') words.push(`Effective pace ${row.pace}, ${by} off the pace PB.`);
      else if (row.paceTone === 'even') words.push(`Effective pace ${row.pace}, level with the pace PB.`);
      else words.push(`Effective pace ${row.pace}.`);
    }
    if (pb) {
      const d = num(s.durationSeconds) - pb.seconds;
      const where = ctx.whereOf?.(pb.slug) || shortEvent(pb.title);
      const clockWord = row.pace ? 'On the clock, ' : '';
      const cap = (/** @type {string} */ t) => (clockWord ? t : t.replace(/^./, (c) => c.toUpperCase()));
      if (row.isPB) words.push(`${clockWord}${cap(`a PB by ${deltaClock(d).replace('−', '')} over the ${clock(pb.seconds)} from ${where}.`)}`);
      else if (Math.round(d) === 0) words.push(`${clockWord}${cap(`level with the PB from ${where}.`)}`);
      else words.push(`${clockWord}${cap(`${deltaClock(d).replace('+', '')} off the PB of ${clock(pb.seconds)} from ${where}.`)}`);
    }
    const day = [];
    if (quickRun && s === quickRun) day.push('quickest run of the race');
    if (slowRun && s === slowRun) day.push('slowest run of the race');
    if (hardest && s === hardest) day.push('the hardest leg by heart rate');
    if (day.length) words.push(`${day.join(', ').replace(/^./, (c) => c.toUpperCase())}.`);
    if (avg > 0) {
      words.push(`Heart averaged ${avg}${zone >= 0 ? ` (${ZONE_NAMES[zone]})` : ''}, peaking at ${max}${peak && s === peak ? ', the highest of the day' : ''}${hot >= 25 ? `; ${hot}% of it at threshold or above` : ''}.`);
    }

    return {
      key: s.key,
      n: i + 1,
      kicker: s.isRun ? `run ${no} of 8` : `station ${no} of 8`,
      label: s.label,
      isRun: !!s.isRun,
      icon: row.icon,
      photo: photos[s.key] || '',
      duration: row.duration || clock(s.durationSeconds) || '—',
      delta: row.delta || '',
      deltaTone: row.deltaTone || '',
      pbTime: row.pbTime || '',
      pbWhere: pb ? shortEvent(pb.title) : '',
      pbUrl: pb ? `/life/activity/${pb.slug}` : '',
      isPB: !!row.isPB,
      pace: row.pace || '',
      paceDelta: row.paceDelta || '',
      paceTone: row.paceTone || '',
      isPacePB: !!row.isPacePB,
      rank: rank && rank.of > 1 ? `${ordinal(rank.pos)} of ${rank.of}` : '',
      rankTitle: rank && rank.of > 1 ? `${ordinal(rank.pos)} fastest of his ${rank.of} ${ctx.divisionLabel || ''} races so far`.replace(/\s+/g, ' ') : '',
      avgHr: avg,
      maxHr: max,
      zone: zone >= 0 ? zone : '',
      zoneName: zone >= 0 ? ZONE_NAMES[zone] : '',
      hot: hot > 0 ? `${hot}%` : '',
      spark: legSpark(vals, lo, hi, maxHr),
      words: words.join(' '),
    };
  });
}

/**
 * Where each category of this race sits among his races in the division up to and
 * including it (simulations excluded): category → { pos, of }. Empty for a simulation.
 * @param {import('./fitness-hyrox.mjs').HyroxHistory|null|undefined} history
 * @param {string} slug
 */
export function legRanks(history, slug) {
  /** @type {Record<string, { pos: number, of: number }>} */
  const out = {};
  const me = history?.races.get(slug);
  const mine = history?.bySlug.get(slug);
  if (!history || !me || !mine || me.isSimulation || !me.divisionKey) return out;
  const t = Date.parse(me.date);
  const peers = [...history.races.values()]
    .filter((r) => !r.isSimulation && r.divisionKey === me.divisionKey && Date.parse(r.date) <= t)
    .map((r) => history.bySlug.get(r.slug)?.values ?? {});
  for (const [cat, secs] of Object.entries(mine.values)) {
    const times = peers.map((v) => v[cat]).filter((x) => num(x) > 0);
    out[cat] = { pos: times.filter((x) => x < secs).length + 1, of: times.length };
  }
  return out;
}
