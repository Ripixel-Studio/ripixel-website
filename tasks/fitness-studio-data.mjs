// @ts-check
/**
 * Overlay studio data (docs/superpowers/specs/2026-12-12-overlay-studio-design.md).
 *
 * The studio (/life/studio) draws James's overlay pieces in the browser; the build only
 * ships the data each piece reads. One JSON per activity and per roundup:
 *
 *   /life/studio-data/a/<slug>.json      an activity
 *   /life/studio-data/r/<key>.json       a roundup (week, month, year)
 *   /life/studio-data/index.json         the picker: id, title, date, type, photo, flags
 *
 * Everything that spans activities is computed here, as it stood on the activity's day:
 * the same race last time, best-effort ranks (runs only), parkrun history and venues,
 * year-to-date totals, the week strip, and the Hyrox PBs per segment and run pace.
 * A field is left out when its data is missing or known to be wrong (the streak), and
 * the piece that needs it doesn't offer itself.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

import { TAGS } from './fitness-theme.mjs';
import { raceOf, raceValues, effectivePaces, shortEvent } from './fitness-hyrox.mjs';
import { parseRecordType, periodLabels } from './fitness-roundup-views.mjs';

export const STUDIO_DATA_DIR = 'life/studio-data';

const num = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** Seconds → "5:39" / "1:29:42". */
export function T(/** @type {number} */ s) {
  const neg = s < 0; s = Math.abs(Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (neg ? '−' : '') + (h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`);
}
/** Seconds per km → "5:23". */
export const paceOf = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;

/** Every `step`th element, so a series is at most `n` long. */
export function downsample(/** @type {any[]} */ v, n = 90) {
  if (!Array.isArray(v) || v.length <= n) return Array.isArray(v) ? v : [];
  const step = v.length / n;
  return Array.from({ length: n }, (_, i) => v[Math.floor(i * step)]);
}
const r1 = (/** @type {any} */ x) => (typeof x === 'number' ? Math.round(x * 10) / 10 : x);

/** The first paragraph of his caption, before FitGlue's generated blocks. */
export function wordsOf(/** @type {string} */ desc) {
  return String(desc || '').split(/\n\s*\n|\u{1F3C6}|\u2728|\u{1F3C3} Parkrun|\u{1F4CA}/u)[0].trim();
}

const day = (/** @type {string} */ iso) => String(iso || '').slice(0, 10);
const startOf = (/** @type {any} */ f) => String(f?.activity?.startTime ?? f?.entry?.startTime ?? '');
const enr = (/** @type {any} */ f) => f?.activity?.enrichments || {};

/** "Rutland Night 10K 2025" and "Rutland Night 10K" are the same race. */
const raceName = (/** @type {string} */ t) => String(t || '').toLowerCase().replace(/\b(19|20)\d\d\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** parkrun time "24:13" / "1:02:03" → seconds. */
function clockSecs(/** @type {unknown} */ t) {
  if (typeof t !== 'string' || !/^\d+(:\d+){1,2}$/.test(t)) return 0;
  return t.split(':').map(Number).reduce((a, b) => a * 60 + b, 0);
}

/** A parkrun: FitGlue's parkrun enrichment, or "parkrun" in a run's title. @param {any} f */
const isParkrun = (f) => !!enr(f).parkrun?.eventName || (f?.tag === 'run' && /parkrun/i.test(String(f?.activity?.title || '')));
/** "Newark parkrun (#46)" / eventName "Newark parkrun" → "Newark". @param {any} f */
const parkrunVenue = (f) => String(enr(f).parkrun?.eventName || f?.activity?.title || '').replace(/\s*\(#\d+\)/, '').replace(/\s*parkrun.*$/i, '').trim() || 'parkrun';

/**
 * The studio's type for an activity: hyrox (an official race file), parkrun, or the site tag.
 * @param {any} f
 */
export function studioType(f) {
  const race = raceOf(f);
  if (race && race.raceType === 'hyrox') return 'hyrox';
  if (isParkrun(f)) return 'parkrun';
  return String(f?.tag || 'other');
}

/** The kicker over the title: "Race · 10K", "parkrun", "Hyrox · Open Men's Solo", "Strength". */
function kickOf(/** @type {any} */ f, /** @type {string} */ type) {
  if (type === 'hyrox') { const r = raceOf(f); return `${r?.isSimulation ? 'Hyrox sim' : 'Hyrox'}${r?.division?.label ? ' · ' + r.division.label : ''}`; }
  if (type === 'parkrun') return 'parkrun';
  const label = (/** @type {any} */ (TAGS))[type]?.label || 'Session';
  if (f?.isRace) { const km = num(f?.entry?.distanceMeters) / 1000; const d = Math.abs(km - 5) < .3 ? '5K' : Math.abs(km - 10) < .4 ? '10K' : Math.abs(km - 21.1) < .5 ? 'Half' : Math.abs(km - 42.2) < .8 ? 'Marathon' : ''; return `Race${d ? ' · ' + d : ''}`; }
  return label;
}

/** A personal record as the PB pieces show it. @param {any} r */
function recordPb(r) {
  const unit = String(r?.unit || '');
  const fmt = (/** @type {number} */ v) => unit === 'seconds' ? T(v) : unit === 'kg' ? `${Math.round(v * 10) / 10} kg` : unit === 'meters' ? `${(v / 1000).toFixed(2)} km` : `${Math.round(v)}${unit ? ' ' + unit : ''}`;
  const p = parseRecordType(r.recordType);
  const what = p.isStrength ? p.label : p.label.toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
  const prev = typeof r.previousValue === 'number' ? r.previousValue : null;
  const diff = prev == null ? null : unit === 'seconds' ? prev - num(r.newValue) : num(r.newValue) - prev;
  return {
    what, short: `${(p.metric || 'PB').toString().replace(/^heaviest.*/i, 'PB')}`.replace(/^PB$/, `${what.split(/\s+/).slice(0, 2).join(' ')} PB`),
    value: fmt(num(r.newValue)), was: prev == null ? '' : fmt(prev),
    delta: diff == null ? 'New' : unit === 'seconds' ? `−${T(diff)}` : `+${Math.round(diff * 10) / 10}${unit === 'kg' ? ' kg' : unit ? ' ' + unit : ''}`,
  };
}

/** Ranking of record types: the heaviest weight first, then estimated 1RM, then the rest. */
const recordRank = (/** @type {any} */ r) => /heaviest_weight/.test(r.recordType) ? 0 : /_1rm$/.test(r.recordType) ? 1 : /fastest|best/.test(r.recordType) ? 2 : 3;

/**
 * Context shared by every activity: sorted lists the per-activity facts look things up in.
 * @param {any[]} files `fitnessActivities`
 */
export function buildContext(files) {
  const list = (Array.isArray(files) ? files : []).filter((f) => f?.slug && startOf(f)).sort((a, b) => startOf(a).localeCompare(startOf(b)));
  return { list };
}

/**
 * Hyrox facts for one race: official splits, each segment and run pace against the
 * division's bests from races on earlier days (a same-day twin never counts), the PB race
 * as a ghost, and the earlier races.
 * @param {any} f @param {any[]} list
 */
function hyroxOf(f, list) {
  const race = raceOf(f); if (!race) return null;
  const date = startOf(f), d0 = day(date), div = race.division?.key;
  const earlier = list.filter((g) => day(startOf(g)) < d0).map((g) => ({ g, r: raceOf(g) }))
    .filter(({ r }) => r && !r.isSimulation && r.division?.key && r.division.key === div)
    .map(({ g, r }) => ({ slug: g.slug, date: day(startOf(g)), event: shortEvent(r.event || g.activity?.title || ''), total: num(r.totalSeconds), values: raceValues(r), paces: r.splitSource === 'official' ? effectivePaces(r, startOf(g)) : null }));
  /** @type {Record<string, number>} */
  const best = {};
  for (const e of earlier) for (const [k, v] of Object.entries(e.values)) if (v > 0 && (!best[k] || v < best[k])) best[k] = v;
  /** @type {Record<string, number>} */
  const runBest = {};
  let paceBest = 0;
  for (const e of earlier) {
    if (!e.paces) continue;
    if (e.paces.overall && (!paceBest || e.paces.overall < paceBest)) paceBest = e.paces.overall;
    for (const [k, v] of Object.entries(e.paces.runs || {})) if (v > 0 && (!runBest[k] || v < runBest[k])) runBest[k] = v;
  }
  const paces = race.splitSource === 'official' ? effectivePaces(race, date) : null;
  const pbRace = earlier.filter((e) => e.total).sort((a, b) => a.total - b.total)[0] || null;
  const total = num(race.totalSeconds);
  return {
    event: shortEvent(race.event || f.activity?.title || ''), division: race.division?.label || '', simulation: !!race.isSimulation,
    total, runSeconds: num(race.runSeconds), stationSeconds: num(race.stationSeconds), roxzoneSeconds: num(race.roxzoneSeconds),
    overallRank: race.overallRank || null, ageGroupRank: race.ageGroupRank || null,
    segs: race.segments.map((/** @type {any} */ s) => ({ key: s.key, label: s.label, isRun: !!s.isRun, sec: num(s.durationSeconds), hr: s.avgHr || null, vs: best[s.key] ? num(s.durationSeconds) - best[s.key] : null })),
    roxVs: best.roxzone ? num(race.roxzoneSeconds) - best.roxzone : null,
    pbTotal: race.isSimulation ? null : (best.total_time || null),
    paces: paces ? { overall: r1(paces.overall), runs: Object.fromEntries(Object.entries(paces.runs || {}).map(([k, v]) => [k, r1(v)])) } : null,
    paceBest: paceBest || null, runBest,
    ghost: pbRace && pbRace.paces ? { event: pbRace.event, date: pbRace.date, total: pbRace.total, runs: pbRace.paces.runs } : null,
    pbRace: pbRace ? { event: pbRace.event, date: pbRace.date, total: pbRace.total } : null,
    history: [...earlier.map((e) => ({ event: e.event, date: e.date, total: e.total })), { event: shortEvent(race.event || ''), date: d0, total, me: true }],
  };
}

/**
 * The studio data for one activity.
 * @param {any} f an activity file @param {{ list: any[] }} ctx
 */
export function activityStudioData(f, ctx) {
  const a = f.activity || {}, e = enr(f), en = f.entry || {}, ad = a.activityData || {};
  const type = studioType(f), date = startOf(f), d0 = day(date);
  const hz = e.heartRateZones?.zones || [];
  const series = /** @type {Record<string, any[]>} */ ({});
  for (const [k, v] of Object.entries(f.series || {})) if (Array.isArray(v) && v.some((x) => x != null)) series[k] = downsample(v).map(r1);
  /** @type {any} */
  const d = {
    v: 1, id: `a:${f.slug}`, slug: f.slug, kind: 'activity', type, tag: f.tag || null, kick: kickOf(f, type),
    title: String(a.title || en.title || '').replace(/\s*[-–]\s*\d{1,2}:\d{2}(:\d{2})?\s*$/, ''), date, url: `/life/activity/${f.slug}`, race: !!f.isRace,
    loc: String(en.locationName || e.location?.locationName || '').split(',')[0] || null,
    words: wordsOf(ad.description) || null,
    dist: num(en.distanceMeters) || null, dur: num(en.durationSeconds) || null,
    hr: en.avgHeartRate || null, maxhr: e.heartRate?.maxBpm || null, kcal: en.caloriesKcal || null,
    cal: e.calories?.comparisonText || null, effort: e.effort || null, weather: e.weather || null,
    recovery: e.recovery || null, goal: (e.goalTracker?.goals || [])[0] || null, milestone: e.distanceMilestone || null,
    zones: hz.length ? hz.map((/** @type {any} */ z) => num(z.minutes)) : null,
    muscles: e.muscleHeatmap?.primary?.length ? { primary: e.muscleHeatmap.primary, secondary: e.muscleHeatmap.secondary || [] } : null,
    power: e.power?.avgWatts ? e.power : null, cadence: e.cadence?.avgRpm ? e.cadence : null,
    elev: e.elevation?.totalGainM ? e.elevation : null,
    pace: e.pace?.avgPaceSecondsPerKm || null,
    splits: (e.pace?.splits || []).map((/** @type {any} */ x) => Math.round(num(x.seconds))).filter(Boolean),
    kmhr: (f.kmSplits || []).map((/** @type {any} */ k) => k.avgHr || null),
    best: (e.bestEfforts?.efforts || []).map((/** @type {any} */ b) => [b.display, Math.round(num(b.timeSeconds))]),
    hdrop: e.hdrop?.totalFluidLossL ? Object.fromEntries(Object.entries(e.hdrop).filter(([k]) => k !== 'timeseries')) : null,
    sweat: (e.hdrop?.timeseries || []).filter((/** @type {any} */ _, /** @type {number} */ i) => i % 3 === 0).map((/** @type {any} */ t) => [t.timeMinutes, t.fluidLossCumulative]),
    series, route: downsample(Array.isArray(f.routePoints) ? f.routePoints : [], 160),
    parkrun: e.parkrun?.eventName ? e.parkrun : null,
    photo: (a.photoUrls || [])[0] || null, photos: a.photoUrls || [],
    records: (e.personalRecords?.records || []).map((/** @type {any} */ r) => ({ ...recordPb(r), type: r.recordType })),
  };
  // strength: sets grouped by exercise, in the order done
  /** @type {{ name: string, sets: number[][] }[]} */
  const sets = [];
  for (const st of ad.sessions?.[0]?.strengthSets || []) {
    const n = st.exerciseName;
    if (!sets.length || sets[sets.length - 1].name !== n) sets.push({ name: n, sets: [] });
    sets[sets.length - 1].sets.push([num(st.weightKg), num(st.reps), Math.round(num(st.durationSeconds)), Math.round(num(st.distanceMeters))]);
  }
  d.sets = sets.length ? sets : null;
  d.volume = en.totalWeightKg || null; d.nsets = en.totalSets || null; d.reps = en.totalReps || null;

  const before = ctx.list.filter((g) => startOf(g) < date);
  const sameYear = ctx.list.filter((g) => startOf(g).slice(0, 4) === d0.slice(0, 4) && startOf(g) <= date);
  d.year = {
    y: Number(d0.slice(0, 4)), sessions: sameYear.length,
    km: Math.round(sameYear.reduce((s, g) => s + num(g.entry?.distanceMeters), 0) / 1000),
    runs: sameYear.filter((g) => g.tag === 'run').length,
    hours: Math.round(sameYear.reduce((s, g) => s + num(g.entry?.durationSeconds), 0) / 3600),
    kg: Math.round(sameYear.reduce((s, g) => s + num(g.entry?.totalWeightKg), 0)),
  };
  // the Monday-to-Sunday week around it (UTC days)
  const dt = new Date(d0 + 'T12:00:00Z'), mon = new Date(dt); mon.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
  d.week = Array.from({ length: 7 }, (_, i) => { const x = new Date(mon); x.setUTCDate(mon.getUTCDate() + i); const k = x.toISOString().slice(0, 10); return { k, tags: ctx.list.filter((g) => day(startOf(g)) === k).map((g) => g.tag || 'other') }; });

  // the same race last time (a race with the same name and distance, earlier)
  if (f.isRace && type !== 'hyrox') {
    const name = raceName(a.title), dist = num(en.distanceMeters);
    const prev = before.filter((g) => raceName(g.activity?.title) === name && day(startOf(g)) < d0 && Math.abs(num(g.entry?.distanceMeters) - dist) < dist * .05).pop();
    if (prev) d.prev = { date: day(startOf(prev)), dur: num(prev.entry?.durationSeconds), splits: (enr(prev).pace?.splits || []).map((/** @type {any} */ x) => Math.round(num(x.seconds))) };
  }
  // best-effort ranks among earlier runs (real runs only: faster than 3:20/km is a mis-tagged effort)
  if (d.tag === 'run' && e.bestEfforts?.efforts?.length) {
    d.ranks = e.bestEfforts.efforts.map((/** @type {any} */ b) => {
      const prior = before.filter((g) => g.tag === 'run').flatMap((g) => (enr(g).bestEfforts?.efforts || []).filter((/** @type {any} */ x) => x.distanceKey === b.distanceKey && x.timeSeconds / x.distanceM * 1000 > 200).map((/** @type {any} */ x) => x.timeSeconds)).sort((p, q) => p - q);
      return { d: b.display, t: Math.round(b.timeSeconds), rank: prior.filter((t) => t < b.timeSeconds).length + 1, of: prior.length + 1, best: Math.round(prior[0] ?? b.timeSeconds) };
    }).filter((/** @type {any} */ r) => r.of > 1);
    if (!d.ranks.length) delete d.ranks;
  }
  // parkrun history and venues, up to and including this one
  if (type === 'parkrun') {
    const pk = [...before, f].filter(isParkrun);
    d.history = pk.map((g) => [day(startOf(g)), clockSecs(enr(g).parkrun?.finishTime) || num(g.entry?.durationSeconds)]);
    /** @type {Record<string, number>} */
    const venues = {};
    for (const g of pk) { const n = parkrunVenue(g); venues[n] = (venues[n] || 0) + 1; }
    d.venues = venues;
  }
  if (type === 'hyrox') {
    d.hyrox = hyroxOf(f, ctx.list);
    if (d.hyrox?.total) d.dur = d.hyrox.total; // the official time, not the watch's
    if (d.hyrox?.event) d.title = `Hyrox ${d.hyrox.event}`; // not "Hyrox Open Men's Solo - London Excel - 01:26:08": the division and time are pieces of their own
  }
  d.pb = pbOf(d);
  return prune(d);
}

/** The one PB the celebration pieces show, or null. @param {any} d */
export function pbOf(d) {
  const h = d.hyrox;
  if (h && !h.simulation) {
    if (h.pbTotal && h.total < h.pbTotal) return { what: `Hyrox ${h.event}`, short: 'Hyrox PB', value: T(h.total), was: T(h.pbTotal), delta: `−${T(h.pbTotal - h.total)}` };
    if (h.paces?.overall && h.paceBest && h.paces.overall < h.paceBest) return { what: 'Running pace', short: 'Pace PB', value: `${paceOf(h.paces.overall)}/km`, was: `${paceOf(h.paceBest)}/km`, delta: `−${paceOf(h.paceBest - h.paces.overall)}/km` };
  }
  if (d.prev && d.dur && d.dur < d.prev.dur) return { what: d.title, short: 'Course PB', value: T(d.dur), was: T(d.prev.dur), delta: `−${T(d.prev.dur - d.dur)}` };
  const r = (d.records || []).slice().sort((p, q) => recordRank(p) - recordRank(q))[0];
  return r && r.was ? { what: r.what, short: r.short, value: r.value, was: r.was, delta: r.delta } : null;
}

/** Drop null / empty fields, so the files stay small and `needs()` can test presence. @param {any} o */
function prune(o) {
  for (const [k, v] of Object.entries(o)) if (v == null || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) delete o[k];
  return o;
}

const ROUNDUP_KEEP = ['periodStart', 'periodEnd', 'totalActivities', 'totalDistanceMeters', 'totalDurationSeconds', 'totalCaloriesKcal', 'totalElevationGainMeters',
  'activityTypeBreakdowns', 'dayEntries', 'muscles', 'places', 'prsAchieved', 'calloutActivities', 'hrZoneMinutes', 'weather', 'bestEfforts',
  'highestSingleLiftKg', 'biggestSessionVolumeKg', 'furthestActivityMeters', 'longestActivityDurationSeconds', 'mostCaloriesSingleKcal'];

/** The studio data for one roundup file ({ key, roundup }). @param {any} file */
export function roundupStudioData(file) {
  const r = file?.roundup || {}, key = String(file?.key || '');
  const labels = periodLabels(key, r);
  /** @type {any} */
  const d = { v: 1, id: `r:${key}`, key, kind: 'roundup', type: 'roundup', period: String(key.split('-')[0]), title: labels.short || key, kick: labels.kicker || 'Roundup', date: r.periodStart, url: `/life/roundup/${key}` };
  for (const k of ROUNDUP_KEEP) if (r[k] != null) d[k] = r[k];
  d.photo = r.photos?.[0]?.url || null;
  d.photos = (r.photos || []).map((/** @type {any} */ p) => p.url).filter(Boolean);
  return prune(d);
}

/** The picker's row for one data object. @param {any} d */
function indexRow(d) {
  return prune({ id: d.id, title: d.title, kick: d.kick, date: d.date, type: d.type, photo: d.photo || null, race: d.race || null, pb: d.pb ? true : null });
}

/**
 * Everything the studio ships: [relative path, JSON] pairs.
 * @param {any[]} activities `fitnessActivities` @param {any[]} roundups `fitnessRoundups`
 * @returns {Array<[string, any]>}
 */
export function buildStudioData(activities, roundups) {
  const ctx = buildContext(activities);
  /** @type {Array<[string, any]>} */
  const out = [];
  const rows = [];
  for (const f of ctx.list) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(String(f.slug))) continue;
    const d = activityStudioData(f, ctx);
    out.push([`a/${f.slug}.json`, d]); rows.push(indexRow(d));
  }
  for (const file of Array.isArray(roundups) ? roundups : []) {
    if (!/^[a-z]+-[0-9-]+$/.test(String(file?.key || ''))) continue;
    const d = roundupStudioData(file);
    out.push([`r/${file.key}.json`, d]); rows.push(indexRow(d));
  }
  rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  out.push(['index.json', { v: 1, items: rows }]);
  return out;
}

/**
 * Writes the studio data under `<outDir>/life/studio-data/`. Unchanged files keep their
 * bytes (stable key order), so a deploy uploads only what changed.
 * @param {{ outDir: string }} config
 */
export function studioDataTask(config) {
  return {
    name: 'studio-data',
    title: 'Overlay studio data (/life/studio-data)',
    config,
    run: async (/** @type {any} */ cfg, /** @type {any} */ ctx) => {
      const files = buildStudioData(ctx.globals.fitnessActivities || [], ctx.globals.fitnessRoundups || []);
      const root = path.join(cfg.outDir, STUDIO_DATA_DIR);
      await fs.mkdir(path.join(root, 'a'), { recursive: true });
      await fs.mkdir(path.join(root, 'r'), { recursive: true });
      let bytes = 0;
      for (const [rel, data] of files) { const s = JSON.stringify(data); bytes += s.length; await fs.writeFile(path.join(root, rel), s); }
      ctx.logger.info(`Studio data: ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB`);
      return {};
    },
  };
}

/**
 * The studio's scripts and styles, copied to `<outDir>/scripts/studio/<name>.<cacheHash>.<ext>`
 * (immutable cache headers, so the hash changes the name): the piece library, the page
 * script, the piece styles, and html-to-image vendored from npm (the PNG export).
 * @param {{ outDir: string, srcDir: string, cacheHash: string }} config
 */
export function studioAssetsTask(config) {
  return {
    name: 'studio-assets',
    title: 'Overlay studio scripts (/scripts/studio)',
    config,
    run: async (/** @type {any} */ cfg) => {
      const out = path.join(cfg.outDir, 'scripts', 'studio');
      await fs.mkdir(out, { recursive: true });
      for (const f of ['pieces.js', 'studio.js', 'pieces.css']) {
        const [base, ext] = f.split('.');
        await fs.copyFile(path.join(cfg.srcDir, f), path.join(out, `${base}.${cfg.cacheHash}.${ext}`));
      }
      const require = createRequire(import.meta.url);
      const dist = path.join(path.dirname(require.resolve('html-to-image/package.json')), 'dist', 'html-to-image.js');
      await fs.copyFile(dist, path.join(out, `html-to-image.${cfg.cacheHash}.js`));
      return {};
    },
  };
}
