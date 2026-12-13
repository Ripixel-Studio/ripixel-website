// @ts-check
/**
 * OG cards: what goes on each page's og:image — data only.
 *
 * One model per activity, race weekend and roundup, built from the same view models
 * the pages render (buildActivityView, buildEventView, buildRoundupView), so a card
 * never disagrees with its page. scripts/fitness-og-cards.mjs draws a model; tasks/fitness-og-
 * images.mjs picks the background, renders and caches. A model carries only what the
 * card draws (and its background photos): any change to what it draws re-renders every
 * OG image.
 *
 * Templates:
 *   event     a race weekend: every race with its total, division, PB badge or gap
 *   race      a Hyrox (hybrid) race: splits as interleaved runs/stations with avg HR
 *   parkrun   a run plus the parkrun PB or the gap to it, km splits, the route
 *   run       distance, time, pace, HR, km splits, the route
 *   strength  sets, volume, the top sets, the session's PBs as the badge
 *   other     rides, walks, classes: the page's four numbers and the route
 *   roundup   week / month / year: totals, calendar heatmap, the period's notables
 */
import { buildActivityView, fmtPace } from './fitness-activity-views.mjs';
import { buildEventView } from './fitness-event-views.mjs';
import { buildRoundupView, calendarDays } from './fitness-roundup-views.mjs';
import { TYPE_INKS, TAGS } from './fitness-theme.mjs';
import { recordLabel } from './fitness-records.mjs';
import { clock, deltaClock } from './fitness-hyrox.mjs';

/** Roundups are not one activity type: paper ground, the /life section violet as the accent. */
export const ROUNDUP_INK = { type: '#F5EFDF', on: '#171311', text: '#7C3AED', accent: '#7C3AED' };

/** @param {unknown} v */
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** @param {unknown} u */
const httpsUrl = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : '');

/** "24:39" / "1:02:03" → seconds (0 when unparsable). @param {unknown} s */
export function parseClock(s) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(s ?? '').trim());
  if (!m) return 0;
  return m[3] !== undefined ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Every parkrun on record, oldest first, for "PB" / "the gap to the PB" on a parkrun
 * card (the export's isTimePb says whether this one was a PB, not what the PB was).
 * @param {any[]} activities  fitnessActivities
 * @returns {{ slug: string, date: number, seconds: number }[]}
 */
export function parkrunHistory(activities) {
  return (Array.isArray(activities) ? activities : [])
    .map((f) => ({ slug: String(f?.slug ?? ''), date: Date.parse(f?.activity?.startTime ?? f?.entry?.startTime ?? '') || 0, seconds: parseClock(f?.activity?.enrichments?.parkrun?.finishTime) }))
    .filter((p) => p.slug && p.date && p.seconds > 0)
    .sort((a, b) => a.date - b.date);
}

/** The photos a card may sit on: the activity's own (https, first three). @param {any} act */
function photosOf(act) {
  const list = (act.photos || []).map(httpsUrl).filter(Boolean);
  return list.slice(0, 3);
}

/** @param {any} race  buildRaceView() output @returns {import('../scripts/fitness-og-cards.mjs').Badge} */
function raceBadge(race) {
  if (!race) return { kind: '', text: '' };
  if (race.isTotalPB) return { kind: 'pb', text: race.totalPbTime ? `New PB · was ${race.totalPbTime}` : 'New PB' };
  if (race.isFirst) return { kind: 'first', text: `PB · first ${race.divisionLabel || 'race'}` };
  if (race.totalDelta) return { kind: 'gap', tone: race.totalTone === 'gain' ? 'gain' : race.totalTone === 'loss' ? 'loss' : '', text: `${race.totalDelta} vs PB ${race.totalPbTime}` };
  if (race.isSimulation) return { kind: 'sim', text: 'Simulation' };
  return { kind: '', text: '' };
}

/** @param {any[]} anchors */
function statsOf(anchors) {
  return (anchors || []).filter((a) => a && a.value && a.value !== '—' && a.label !== 'activity type').map((a) => ({ value: String(a.value), unit: a.unit || '', label: a.label }));
}

/** @param {...string} bits */
const joinDot = (...bits) => bits.filter(Boolean).join(' · ');

/**
 * Km splits for the column chart. A short last split (a partial km) is dropped.
 * @param {any[]} kmSplits
 */
export function splitsOf(kmSplits) {
  const list = (Array.isArray(kmSplits) ? kmSplits : []).filter((s) => num(s?.durationSeconds) > 0 && num(s?.km) > 0);
  if (list.length < 2) return [];
  const sorted = list.map((s) => num(s.durationSeconds)).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const kept = list.filter((s, i) => !(i === list.length - 1 && num(s.durationSeconds) < median * 0.6));
  return kept.map((s) => ({ km: num(s.km), seconds: num(s.durationSeconds), pace: fmtPace(num(s.durationSeconds)) }));
}

/** The heaviest set of each exercise, by volume, as list rows. @param {any[]} sets  every session's strengthSets @param {Set<string>} prExercises */
export function topSets(sets, prExercises = new Set()) {
  /** @type {Map<string, { name: string, volume: number, best: any }>} */
  const by = new Map();
  for (const s of Array.isArray(sets) ? sets : []) {
    const name = String(s?.exerciseName ?? '').trim();
    if (!name) continue;
    const e = by.get(name) || { name, volume: 0, best: null };
    e.volume += num(s.reps) * num(s.weightKg);
    const better = !e.best
      || num(s.weightKg) > num(e.best.weightKg)
      || (num(s.weightKg) === num(e.best.weightKg) && (num(s.reps) > num(e.best.reps) || num(s.durationSeconds) > num(e.best.durationSeconds) || num(s.distanceMeters) > num(e.best.distanceMeters)));
    if (better) e.best = s;
    by.set(name, e);
  }
  const fmtKg = (/** @type {number} */ kg) => (kg % 1 === 0 ? String(kg) : kg.toFixed(1));
  return [...by.values()]
    .sort((a, b) => b.volume - a.volume)
    .map((e) => {
      const b = e.best;
      let value;
      if (num(b.weightKg) > 0 && num(b.reps) > 0) value = `${fmtKg(num(b.weightKg))} kg × ${num(b.reps)}`;
      else if (num(b.durationSeconds) > 0) value = clock(num(b.durationSeconds)) + (num(b.weightKg) > 0 ? ` × ${fmtKg(num(b.weightKg))} kg` : '');
      else if (num(b.distanceMeters) > 0) value = `${Math.round(num(b.distanceMeters))} m` + (num(b.weightKg) > 0 ? ` × ${fmtKg(num(b.weightKg))} kg` : '');
      else value = `${num(b.reps)} reps`;
      return { name: e.name, value, tag: prExercises.has(e.name.toLowerCase()) ? 'PB' : '' };
    });
}

const PR_ORDER = ['heaviest', '1rm', 'fastest', 'longest', 'set_volume', 'volume', 'reps', 'elevation', 'best'];

/**
 * An activity's records for the PB badge, heaviest lifts and fastest times first.
 * @param {any[]} records  enrichments.personalRecords.records ({ recordType, … })
 * @returns {{ name: string, metric: string }[]}
 */
export function sessionPrs(records) {
  return (Array.isArray(records) ? records : [])
    .filter((r) => r && typeof r.recordType === 'string')
    .map((r) => {
      const label = recordLabel(r.recordType);
      return { name: label.name, metric: label.metric, order: PR_ORDER.indexOf(label.metricKey) };
    })
    .sort((a, b) => (a.order === -1 ? 99 : a.order) - (b.order === -1 ? 99 : b.order))
    .map(({ name, metric }) => ({ name, metric }));
}

/** The exercise names (lower-case) that a record names. @param {any[]} records */
function prExerciseNames(records) {
  return new Set((records || []).map((r) => recordLabel(r?.recordType).name.toLowerCase()).filter(Boolean));
}

/**
 * The model for one activity, or null when it has no usable slug.
 * @param {any} file  an element of fitnessActivities
 * @param {any} index  fitnessIndex
 * @param {{ hyrox?: any, parkruns?: ReturnType<typeof parkrunHistory>, photoDims?: any }} [opts]
 */
export function activityOgModel(file, index, opts = {}) {
  const view = buildActivityView(file, index, { hyrox: opts.hyrox ?? null, photoDims: opts.photoDims });
  const act = view.act;
  if (!act.slug) return null;
  const typeKey = act.typeKey;
  const ink = TYPE_INKS[typeKey] || TYPE_INKS.other;
  const en = file?.activity?.enrichments || {};
  const records = Array.isArray(en.personalRecords?.records) ? en.personalRecords.records : [];
  const base = {
    kind: 'activity',
    id: act.slug,
    ink,
    photos: photosOf(act),
    dateLine: joinDot(act.dateStamp, act.locationName),
  };

  if (act.race) {
    const race = act.race;
    const segs = Array.isArray(file?.race?.segments) ? file.race.segments : [];
    // The race's own brand (HYROX, ATHX, DEKA), not the tag's label (HYBRID).
    const brand = String(file?.race?.raceType || '').toUpperCase() || 'HYROX';
    return {
      ...base,
      template: 'race',
      pill: brand,
      watermark: race.event ? String(race.event) : brand,
      kicker: joinDot(brand, race.isSimulation ? 'simulation' : race.divisionLabel),
      title: race.event ? `${brand} ${race.event}` : act.title,
      total: race.total || '—',
      badge: raceBadge(race),
      ranks: race.ranks,
      partner: race.partner,
      rows: race.rows.map((/** @type {any} */ r, /** @type {number} */ i) => ({ ...r, seconds: num(segs[i]?.durationSeconds) })),
    };
  }

  const prs = sessionPrs(records);
  const prBadge = prs.length
    ? { kind: /** @type {const} */ ('pb'), text: prs.length === 1 ? `PB · ${prs[0].metric.toLowerCase()} ${prs[0].name}` : `${prs.length} personal records` }
    : { kind: /** @type {const} */ (''), text: '' };

  if (act.parkrun) {
    const pk = act.parkrun;
    const me = parseClock(pk.finishTime);
    const t = Date.parse(act.dateIso) || 0;
    const before = (opts.parkruns || []).filter((p) => p.date < t && p.slug !== act.slug);
    const best = before.length ? Math.min(...before.map((p) => p.seconds)) : 0;
    let badge = prBadge;
    if (pk.isTimePb) badge = { kind: 'pb', text: best ? `New parkrun PB · was ${clock(best)}` : 'New parkrun PB' };
    else if (best && me) badge = { kind: 'gap', tone: me <= best ? 'gain' : 'loss', text: `${deltaClock(me - best)} vs PB ${clock(best)}` };
    const splits = splitsOf(file?.kmSplits);
    return {
      ...base,
      template: 'parkrun',
      pill: 'PARKRUN',
      watermark: pk.totalParkruns ? `No. ${pk.totalParkruns}` : 'parkrun',
      kicker: joinDot('parkrun', pk.eventName),
      title: act.title,
      badge,
      stats: statsOf(act.anchors),
      splits,
      route: Array.isArray(file?.routePoints) ? file.routePoints : [],
    };
  }

  if (typeKey === 'run') {
    return {
      ...base,
      template: 'run',
      pill: act.typeLabel === 'RUN' ? 'RUN' : act.typeLabel,
      kicker: joinDot(act.typeLabel, act.source ? `via ${act.source}` : ''),
      title: act.title,
      badge: prBadge,
      stats: statsOf(act.anchors),
      splits: splitsOf(file?.kmSplits),
      route: Array.isArray(file?.routePoints) ? file.routePoints : [],
    };
  }

  const sessions = Array.isArray(file?.activity?.activityData?.sessions) ? file.activity.activityData.sessions : [];
  const sets = sessions.flatMap((/** @type {any} */ s) => (Array.isArray(s?.strengthSets) ? s.strengthSets : []));
  if (act.category === 'strength' && sets.length) {
    return {
      ...base,
      template: 'strength',
      pill: act.source === 'Hevy' ? 'HEVY' : 'STRENGTH',
      kicker: joinDot(act.typeLabel, act.source ? `via ${act.source}` : ''),
      title: act.title,
      badge: prBadge,
      stats: statsOf(act.anchors).filter((s) => s.label !== 'personal records' || s.value !== '—'),
      topSets: topSets(sets, prExerciseNames(records)),
    };
  }

  return {
    ...base,
    template: 'other',
    pill: TAGS[/** @type {keyof typeof TAGS} */ (typeKey)]?.label.toUpperCase() || 'FITNESS',
    kicker: joinDot(act.typeLabel, act.source ? `via ${act.source}` : ''),
    title: act.title,
    badge: prBadge,
    stats: statsOf(act.anchors),
    route: Array.isArray(file?.routePoints) && act.category === 'cardio-distance' ? file.routePoints : [],
  };
}

/**
 * The model for one race weekend.
 * @param {any} event  an element of buildHyroxHistory().events
 * @param {any} history
 * @param {any} index
 * @param {{ photoDims?: any }} [opts]
 */
export function eventOgModel(event, history, index, opts = {}) {
  const page = buildEventView(event, history, index, { photoDims: opts.photoDims });
  const ev = page.ev;
  const races = ev.cards.map((/** @type {any} */ c) => ({
    date: c.date,
    division: c.division,
    total: c.total,
    badge: c.isPB ? { kind: 'pb', text: c.totalPbTime ? `New PB · was ${c.totalPbTime}` : 'New PB' }
      : c.isFirst ? { kind: 'first', text: c.firstLabel || 'PB · first race' }
        : c.totalDelta ? { kind: 'gap', tone: c.totalTone === 'gain' ? 'gain' : c.totalTone === 'loss' ? 'loss' : '', text: `${c.totalDelta} vs PB ${c.totalPbTime}` }
          : { kind: '', text: '' },
    ranks: c.ranks,
    partner: c.partner,
    avgHr: c.avgHr,
  }));
  const collage = ev.collage.map((/** @type {any} */ c) => httpsUrl(c.src)).filter(Boolean);
  const more = ev.cards.flatMap((/** @type {any} */ c) => c.photos || []).map(httpsUrl).filter((u) => u && !collage.includes(u));
  return {
    kind: 'event',
    id: ev.slug,
    template: 'event',
    watermark: `${ev.raceCount} races`,
    ink: TYPE_INKS[/** @type {keyof typeof TYPE_INKS} */ (ev.typeKey)] || TYPE_INKS.hybrid,
    pill: 'RACE WEEKEND',
    kicker: joinDot('race weekend', ev.range, ev.venue),
    title: ev.name,
    races,
    raceCount: ev.raceCount,
    totalTime: ev.totalTime,
    pbCount: ev.pbCount,
    divisionCount: ev.divisionCount,
    collage,
    photos: [...collage, ...more].slice(0, 3),
  };
}

const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/**
 * Calendar cells for the heatmap: Monday-first, a column per week.
 * @param {'week'|'month'|'year'} type @param {any} r  the roundup
 */
export function roundupCalendar(type, r) {
  const days = calendarDays(r?.periodStart, r?.periodEnd, r?.dayEntries);
  /** @type {{ level: number, dow: number, col: number, label: string }[]} */
  const out = [];
  /** @type {{ col: number, label: string }[]} */
  const months = [];
  let col = 0;
  let lastMonth = -1;
  days.forEach((d, i) => {
    const dow = (d.date.getUTCDay() + 6) % 7;
    if (i > 0 && dow === 0) col++;
    const m = d.date.getUTCMonth();
    if (type === 'year' && m !== lastMonth) { months.push({ col, label: MONTHS[m] }); lastMonth = m; }
    out.push({ level: d.level, dow, col, label: type === 'week' ? `${DOW[dow]} ${d.date.getUTCDate()}` : '' });
  });
  return { type, days: out, months };
}

/**
 * The period's notables as up to three card lines: one per block first (watching,
 * listening, reading), then outings, then whatever is left in recency order.
 * @param {any} life  buildRoundupLife's output (or null)
 * @returns {{ lines: string[], more: number } | null}
 */
export function roundupLifeLines(life) {
  const blocks = life?.blocks || [];
  const queues = blocks.map((/** @type {any} */ b) => (b.items || []).map((/** @type {any} */ it) => {
    const kind = String(it.kindLabel || '');
    const head = kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : '';
    return head ? `${head} · ${it.title}` : String(it.title);
  }));
  const total = queues.reduce((/** @type {number} */ s, /** @type {string[]} */ q) => s + q.length, 0);
  if (!total) return null;
  const lines = [];
  for (const q of queues) if (lines.length < 3 && q.length) lines.push(q.shift());
  for (let i = 0; lines.length < 3 && i < 3; i++) for (const q of queues) if (lines.length < 3 && q.length) lines.push(q.shift());
  return { lines, more: total - lines.length };
}

/**
 * The model for one roundup.
 * @param {any} file  an element of fitnessRoundups
 * @param {any} ctx   buildRoundupView's ctx (byKey, neighbours, activitySlugs, showPhotoGallery)
 */
export function roundupOgModel(file, ctx) {
  const view = buildRoundupView(file, ctx);
  const r = file.roundup || {};
  const type = view.type;
  return {
    kind: 'roundup',
    id: file.key,
    template: 'roundup',
    ink: ROUNDUP_INK,
    pill: type === 'week' ? 'WEEKLY ROUNDUP' : type === 'month' ? 'MONTHLY ROUNDUP' : 'YEAR IN REVIEW',
    kicker: joinDot(view.kicker, view.dateRange),
    title: type === 'year' ? `${view.title} in review` : view.title,
    totals: view.totals.filter((/** @type {any} */ t) => t.value && t.value !== '—'),
    calendar: roundupCalendar(/** @type {any} */ (type), r),
    // The export's own photo picks, behind the profile's gallery switch (the page draws its own mosaic).
    photos: ctx.showPhotoGallery ? (r.photos || []).map((/** @type {any} */ p) => httpsUrl(p?.url)).filter(Boolean).slice(0, 3) : [],
    life: roundupLifeLines(view.life),
  };
}

