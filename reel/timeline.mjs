// @ts-check
/**
 * The year reel's clock: how long each scene runs, where it starts, the frame its card is
 * taken from, and how the Story cut splits. Plain JS with no imports, so the Node build
 * (tasks/fitness-year-reel.mjs, its tests) and the Remotion bundle (reel/index.jsx) share it.
 *
 * Everything is on a 120 bpm grid (a beat is 15 frames at 30 fps), so cuts land on a beat
 * whatever track goes under it in Instagram.
 */

export const FPS = 30;
export const BEAT = 15;
/** A Story part's ceiling: Instagram cuts Stories at 60 s; 58 s leaves room for its re-encode. */
export const STORY_MAX = 58 * FPS;
/** The ink wipe between scenes, centred on the cut. */
export const WIPE = 24;

/**
 * Beats per scene, in reel order. A full year is 271 beats: 135.5 s. Each scene's entrances
 * land by its old length; the last 5 beats (2.5 s) are a hold to read it (James, 2026-12-15).
 */
export const SCENE_BEATS = /** @type {const} */ ({
  cover: 17, start: 15, numbers: 23, vs: 17, days: 23, arc: 17, clock: 19,
  races: 17, hyrox: 19, regulars: 21, pbs: 19, mix: 15, awards: 17, offclock: 17, next: 15,
});

/**
 * @typedef {{ id: string, n: number, from: number, frames: number, hold: number }} Slot
 *   from: the scene's first frame in the reel; hold: the frame (within the scene) its card is taken from
 */

/**
 * The deck's cards as scenes back to back. A card with no scene length is left out.
 * @param {{ cards: { id: string, n: number }[] }} deck
 * @returns {Slot[]}
 */
export function timeline(deck) {
  /** @type {Slot[]} */
  const out = [];
  let from = 0;
  for (const card of deck?.cards || []) {
    const beats = /** @type {Record<string, number>} */ (SCENE_BEATS)[card.id];
    if (!beats) continue;
    const frames = beats * BEAT;
    out.push({ id: card.id, n: card.n, from, frames, hold: frames - BEAT });
    from += frames;
  }
  return out;
}

/** @param {Slot[]} tl */
export const totalFrames = (tl) => tl.reduce((t, s) => t + s.frames, 0);

/**
 * The Story cut in parts of at most `max` frames, cut only between scenes, packed in order.
 * @param {Slot[]} tl @param {number} [max]
 * @returns {{ part: number, from: number, frames: number, ids: string[] }[]}
 */
export function storyParts(tl, max = STORY_MAX) {
  /** @type {{ part: number, from: number, frames: number, ids: string[] }[]} */
  const parts = [];
  for (const s of tl) {
    const cur = parts[parts.length - 1];
    if (cur && cur.frames + s.frames <= max) {
      cur.frames += s.frames;
      cur.ids.push(s.id);
    } else {
      parts.push({ part: parts.length + 1, from: s.from, frames: s.frames, ids: [s.id] });
    }
  }
  return parts;
}
