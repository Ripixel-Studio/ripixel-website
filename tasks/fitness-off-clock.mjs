// @ts-check
/**
 * Off the clock: the year's non-fitness side for the year in review (chapter 10 on the
 * page, scene 11 in the reel), from the box's period sidecar (`life/period/<key>.json`,
 * fetched as `lifePeriods`). Counts only what the sidecar totals; gigs have no total, so
 * they appear as the titles he saw, never as a number.
 */

/** Kind codes the box sends -> plain words (the same words the roundup's life block uses). */
const KIND = /** @type {Record<string, string>} */ ({
  film: 'film', season: 'TV', episode: 'TV', series: 'TV', creator: 'channel', video: 'video',
  artist: 'artist', track: 'track', podcast: 'podcast', book: 'book', audiobook: 'audiobook',
});

/** @param {unknown} v */
const n = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);
/** @param {unknown} s @param {number} max */
export const clip = (s, max) => { const t = String(s ?? '').trim(); return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t; };

/**
 * The books finished in a year, from the hub's shelf (life/index.json sections.reading.shelf,
 * the list /life/reading draws), earliest first. The sidecar only names a few notable books,
 * some still being heard, so when the shelf has the year it is the list and the count.
 * "(Dramatized Adaptation)" goes; "(Part 1 of 2)" becomes part "1/2".
 * @param {{ shelf?: any[], year?: number }} [opts]
 * @returns {{ title: string, by: string, part: string, month: string }[]}
 */
export function finishedIn(opts = {}) {
  const y = String(opts.year ?? '');
  if (!/^\d{4}$/.test(y) || !Array.isArray(opts.shelf)) return [];
  return opts.shelf
    .filter((b) => b && String(b.finished ?? '').startsWith(`${y}-`) && String(b.title ?? '').trim())
    .map((b, i) => ({ b, i }))
    .sort((a, c) => String(a.b.finished).localeCompare(String(c.b.finished)) || a.i - c.i)
    .map(({ b }) => {
      let title = String(b.title).replace(/\s*\((?:Dramati[sz]ed Adaptation|Unabridged)\)/gi, '').trim();
      const part = /\s*\(Part (\d+) of (\d+)\)/i.exec(title);
      if (part) title = title.replace(part[0], '').trim();
      return { title, by: String(b.by ?? '').trim(), part: part ? `${part[1]}/${part[2]}` : '', month: String(b.finished).slice(0, 7) };
    });
}

/**
 * @param {any} period  the year's sidecar, or nothing
 * @param {{ shelf?: any[], year?: number }} [opts]  the hub shelf, for the year's books
 * @returns {{ numbers: { key: string, value: number, display: string, label: string }[], saw: string[], notables: { kind: string, title: string }[] } | null}
 */
export function offTheClock(period, opts = {}) {
  if (!period || typeof period !== 'object') return null;
  const t = (/** @type {string} */ name) => period?.[name]?.totals || {};
  const rows = [
    ['tracks', n(t('listening').tracks), 'tracks played'],
    ['podcasts', n(t('listening').podcastEpisodes), 'podcast episodes'],
    ['books', finishedIn(opts).length || n(t('reading').books), 'books finished'],
    ['films', n(t('watching').films), 'films watched'],
    ['cinema', n(t('watching').cinema), 'trips to the cinema'],
  ];
  const numbers = rows.filter(([, v]) => Number(v) > 0)
    .map(([key, v, label]) => ({ key: String(key), value: Number(v), display: Number(v).toLocaleString('en-GB'), label: String(label) }));
  const live = period.live ?? period.outings;
  const saw = (Array.isArray(live?.notable) ? live.notable : [])
    .map((/** @type {any} */ x) => clip(x?.title, 40)).filter(Boolean).slice(0, 6);
  const notables = ['watching', 'listening', 'reading']
    .flatMap((name) => (Array.isArray(period[name]?.notable) ? period[name].notable : []))
    .map((/** @type {any} */ x) => ({ kind: KIND[x?.kind] || '', title: clip(x?.title, 40) }))
    .filter((x) => x.kind && x.title).slice(0, 4);
  if (!numbers.length && !saw.length) return null;
  return { numbers, saw, notables };
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-03" -> "Mar" ('' when it is not a month). @param {unknown} m */
const monthOf = (m) => { const x = /^\d{4}-(\d{2})/.exec(String(m ?? '')); return x ? MON[Number(x[1]) - 1] || '' : ''; };
/** A part's notables of some kinds, earliest month first. @param {any} part @param {string[]} kinds */
const notablesOf = (part, kinds) => (Array.isArray(part?.notable) ? part.notable : [])
  .filter((/** @type {any} */ x) => x && kinds.includes(x.kind) && String(x.title ?? '').trim())
  .map((/** @type {any} */ x, /** @type {number} */ i) => ({ x, i }))
  .sort((a, b) => String(a.x.month ?? '').localeCompare(String(b.x.month ?? '')) || a.i - b.i)
  .map(({ x }) => x);
/** At most n of a list, evenly spaced, the first and the last kept. @template T @param {T[]} xs @param {number} n @returns {T[]} */
const spread = (xs, n) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.round((i * (xs.length - 1)) / (n - 1))]));
/** @param {[string, number, string, string?][]} rows */
const numbersOf = (rows) => rows.filter(([, v]) => v > 0)
  .map(([key, v, label, unit = '']) => ({ key, value: v, display: v.toLocaleString('en-GB'), label, unit }));

/**
 * Off the clock in four parts, for the page's chapter: watching (the numbers, the posters
 * in the order of the year, the YouTube channels by days watched), listening (artists and
 * podcasts), reading (the books, with authors) and saw it live (the shows, in date order;
 * no count, the sidecar has no total). A part with nothing in it is null; no sidecar, or
 * an empty one, is null.
 * @param {any} period
 * @param {{ shelf?: any[], year?: number }} [opts]  the hub shelf: the year's books, when it has them
 */
export function offTheClockParts(period, opts = {}) {
  if (!period || typeof period !== 'object') return null;
  const t = (/** @type {string} */ name) => period?.[name]?.totals || {};
  const w = t('watching'), l = t('listening'), r = t('reading');

  const posters = notablesOf(period.watching, ['film', 'series', 'season']).filter((x) => /^https:\/\//.test(String(x.poster ?? '')))
    .map((x) => ({ title: clip(x.title, 40), poster: String(x.poster), kind: KIND[x.kind] || '', reason: clip(x.reason, 48), month: monthOf(x.month) }));
  const channels = notablesOf(period.watching, ['creator'])
    .map((x) => ({ title: clip(x.title, 32), days: n(/on (\d+) days?/.exec(String(x.reason ?? ''))?.[1]) }))
    .sort((a, b) => b.days - a.days).slice(0, 6);
  const watchingNumbers = numbersOf([
    ['films', n(w.films), 'films'], ['cinema', n(w.cinema), 'trips to the cinema'], ['episodes', n(w.episodes), 'episodes of telly'],
    ['tv', n(w.hours), 'hours of telly', 'h'], ['youtube', n(w.youtubeHours), 'hours of YouTube', 'h'],
  ]);
  const watching = watchingNumbers.length || posters.length || channels.length
    ? { numbers: watchingNumbers, posters: spread(posters, 12), channels } : null;

  const artists = notablesOf(period.listening, ['artist']).map((x) => ({ title: clip(x.title, 28), month: monthOf(x.month) })).slice(0, 10);
  const podcasts = notablesOf(period.listening, ['podcast']).map((x) => ({ title: clip(x.title, 36), month: monthOf(x.month) })).slice(0, 4);
  const listeningNumbers = numbersOf([['tracks', n(l.tracks), 'tracks played'], ['podcasts', n(l.podcastEpisodes), 'podcast episodes']]);
  const listening = listeningNumbers.length || artists.length || podcasts.length ? { numbers: listeningNumbers, artists, podcasts } : null;

  const shelf = finishedIn(opts);
  const books = shelf.length
    ? shelf.map((x) => ({ title: clip(x.title, 40), by: clip(x.by, 32), part: x.part, kind: 'audiobook', month: monthOf(x.month) })).slice(0, 30)
    : notablesOf(period.reading, ['book', 'audiobook'])
      .map((x) => ({ title: clip(x.title, 44), by: clip(x.by, 32), part: '', kind: KIND[x.kind] || '', month: monthOf(x.month) })).slice(0, 8);
  const readingNumbers = numbersOf([['books', shelf.length || n(r.books), 'books finished']]);
  const reading = readingNumbers.length || books.length ? { numbers: readingNumbers, books } : null;

  const shows = notablesOf(period.live ?? period.outings, ['gig', 'show', 'event'])
    .map((x) => ({ title: clip(x.title, 40), month: monthOf(x.month) })).slice(0, 12);
  const live = shows.length ? { numbers: [], shows } : null;

  if (!watching && !listening && !reading && !live) return null;
  return { watching, listening, reading, live };
}
