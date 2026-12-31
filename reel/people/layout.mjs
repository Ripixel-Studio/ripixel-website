// @ts-check
// Pure layout and timing for the people reels, kept out of the JSX so the tests can reach it.

/** Beats per scene (a beat is 15 frames): on the grid, like the stats reel. */
export const PEOPLE_BEATS = /** @type {Record<string, number>} */ ({
  cover: 8, booth: 14, flipbook: 16, conveyor: 16, springs: 18, pile: 15, neon: 12, road: 28,
  slam: 13, big: 11, pan: 11, quote: 10, thanks: 12,
});

/**
 * Where a photo sits in a box: scaled to cover it, pulled in further when the people are
 * small in the frame (up to `max` times), and moved so they are in the middle.
 * @param {{ w: number, h: number, f?: number[] }} p  its size, and the people as [x, y, w, h] fractions
 * @param {number} W @param {number} H @param {{ fill?: number, max?: number, cy?: number }} [o]
 *   fill: how much of the box the people should take; cy: where their middle goes, 0–1
 */
export function frame(p, W, H, o = {}) {
  const { fill = 0.72, max = 2.2, cy = 0.44 } = o;
  const [fx, fy, fw, fh] = p.f || [0.3, 0.25, 0.4, 0.3];
  const cover = Math.max(W / p.w, H / p.h);
  const want = Math.min((W * fill) / (fw * p.w), (H * fill * 0.7) / (fh * p.h));
  const s = Math.min(Math.max(cover, want), cover * max);
  const w = p.w * s, h = p.h * s;
  const clamp = (/** @type {number} */ v, /** @type {number} */ lo) => Math.min(0, Math.max(lo, v));
  return { width: w, height: h, left: clamp(W / 2 - (fx + fw / 2) * w, W - w), top: clamp(H * cy - (fy + fh / 2) * h, H - h) };
}

/** The Anton size that fits `text` in `width` on `lines` lines, no bigger than `most`. @param {string} text @param {number} width @param {number} most @param {number} [lines] */
export function fitSize(text, width, most, lines = 1) {
  const words = String(text).split(/\s+/);
  const longest = Math.max(...words.map((w) => w.length));
  const total = String(text).length;
  const EM = 0.47; // Anton caps, on average, with a little air
  // lines never fill evenly, so more of them need more slack
  const perLine = lines === 1 ? total : Math.max(longest, (total / lines) * 1.22);
  return Math.floor(Math.min(most, width / (perLine * EM)));
}

/** A small, repeatable wobble in [-1, 1] for the i-th thing. @param {number} i @param {number} [salt] */
export const jig = (i, salt = 0) => { const x = Math.sin((i + 1) * 127.1 + salt * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };

/**
 * The wall of the last scene: columns and rows for `n` photos over W×H, tiles about 3:4.
 * @param {number} n @param {number} W @param {number} H
 */
export function wallGrid(n, W, H) {
  let best = { cols: 1, rows: 1, err: Infinity };
  for (let cols = 2; cols <= 6; cols++) for (let rows = 2; rows <= 9; rows++) {
    const tile = (W / cols) / (H / rows);
    const spare = cols * rows - n;
    const err = Math.abs(Math.log(tile / 0.8)) + (spare > 0 ? spare * 0.05 : -spare * 0.03);
    if (err < best.err) best = { cols, rows, err };
  }
  return { cols: best.cols, rows: best.rows };
}
