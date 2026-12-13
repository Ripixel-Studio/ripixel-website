// Pure layout and timing for the reel's scenes, kept out of the JSX so the tests can reach it.

/** Frames over which "every single day" fills (scene-local). */
export const FILL = [26, 206];

/**
 * The frame day i of n starts to pop in: the year fills over FILL, eased in and out, and
 * every day (the 366th of a leap year too) starts by FILL[1], so each has the rest of the
 * scene to settle.
 * @param {number} i @param {number} n
 */
export function dayStart(i, n) {
  const t = n > 1 ? i / (n - 1) : 0;
  // inverse of an in-out quad: the fill is slow, fast, slow, as the counter climbs
  const u = t < 0.5 ? Math.sqrt(t / 2) : 1 - Math.sqrt((1 - t) / 2);
  return FILL[0] + u * (FILL[1] - FILL[0]);
}

/**
 * Rows for the arc's high labels (each `labelW` wide, its left edge at x, pulled in to end
 * by `width`): a label goes in the first row where it clears the last one; two rows at most,
 * -1 for a high whose label would not fit (its pin still shows).
 * @param {number[]} xs @param {number} width @param {number} labelW @param {number} [maxRows]
 * @returns {number[]}
 */
export function labelRows(xs, width, labelW, maxRows = 2) {
  /** @type {number[]} */
  const ends = [];
  const order = xs.map((x, i) => ({ x: Math.min(x, width - labelW), i })).sort((a, b) => a.x - b.x);
  const rows = xs.map(() => -1);
  for (const { x, i } of order) {
    let r = ends.findIndex((e) => x >= e);
    if (r < 0 && ends.length < maxRows) { r = ends.length; ends.push(-Infinity); }
    if (r < 0) continue;
    rows[i] = r;
    ends[r] = x + labelW;
  }
  return rows;
}

/**
 * Where the cover puts its title block (the strap line, the title, the year, the strap),
 * and the sessions sticker. With photos the block sits under them and the title rises in;
 * without, the block is centred and already settled on frame 0 (the Reel's thumbnail).
 * @param {{ top: number, bottom: number }} safe @param {boolean} hasPhotos
 */
export function coverLayout(safe, hasPhotos) {
  const BLOCK = 560; // strap line to the last strap line
  const titleTop = hasPhotos ? safe.top + 650 : Math.round(safe.top + 220 + (safe.bottom - safe.top - 220 - BLOCK) / 2);
  return { titleTop, stickerTop: Math.max(safe.top, titleTop - 230), settled: !hasPhotos };
}
