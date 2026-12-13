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
 * @param {any} period  the year's sidecar, or nothing
 * @returns {{ numbers: { key: string, value: number, display: string, label: string }[], saw: string[], notables: { kind: string, title: string }[] } | null}
 */
export function offTheClock(period) {
  if (!period || typeof period !== 'object') return null;
  const t = (/** @type {string} */ name) => period?.[name]?.totals || {};
  const rows = [
    ['tracks', n(t('listening').tracks), 'tracks played'],
    ['podcasts', n(t('listening').podcastEpisodes), 'podcast episodes'],
    ['books', n(t('reading').books), 'books finished'],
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
