// @ts-check
/**
 * The year reel, rendered: the Remotion project in reel/ (scenes in the riso zine look)
 * turned into the share deck's files.
 *
 *   findChrome / ensureChrome  the headless Chrome Remotion drives, kept OUTSIDE
 *                              node_modules (deploy_site.sh runs `npm ci`, which would
 *                              wipe node_modules/.remotion and download it every deploy)
 *   bundleReel                 webpack-bundle reel/ once per process (memoised)
 *   renderReel                 the cards (each scene's hold frame, Story cut), the Reel
 *                              cut (one file), the Story cut in parts (≤ 58 s each)
 *
 * Spec: docs/superpowers/specs/2026-12-13-year-reel-design.md. The composition works out
 * its own scene slots (reel/index.jsx calculateMetadata), so the scenes that exist and the
 * timeline live in one place; this module reads them back from selectComposition.
 */
import fs from 'node:fs/promises';
import fss from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Where ensureChrome keeps Chrome, relative to the home directory. */
export const CHROME_REL = '.cache/remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell';
const FONTS = [
  ['@fontsource/anton/files/anton-latin-400-normal.woff2', 'anton-400.woff2'],
  ['@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2', 'jbm-400.woff2'],
  ['@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2', 'jbm-700.woff2'],
];
const silent = { info() {}, warn() {}, debug() {} };

/**
 * Chrome for Remotion: $REMOTION_CHROME when it exists, else the copy under the home
 * directory, else '' (none).
 * @param {Record<string, string|undefined>} [env] @param {string} [home]
 */
export function findChrome(env = process.env, home = os.homedir()) {
  if (env.REMOTION_CHROME) return fss.existsSync(env.REMOTION_CHROME) ? env.REMOTION_CHROME : '';
  const p = path.join(home, CHROME_REL);
  return fss.existsSync(p) ? p : '';
}

/**
 * Chrome, downloading it once if the box has none: Remotion fetches it into
 * node_modules/.remotion, and it is copied to ~/.cache/remotion where `npm ci` cannot reach.
 * @param {{ info: Function, warn: Function }} [logger]
 * @returns {Promise<string>}
 */
export async function ensureChrome(logger = silent) {
  const found = findChrome();
  if (found) return found;
  logger.info('Year reel: downloading headless Chrome (once; kept in ~/.cache/remotion)');
  const { ensureBrowser } = await import('@remotion/renderer');
  const status = await ensureBrowser();
  if (status.type !== 'local-puppeteer-browser') throw new Error(`no Chrome for Remotion (${status.type})`);
  const src = path.join(ROOT, 'node_modules/.remotion/chrome-headless-shell');
  const dest = path.join(os.homedir(), '.cache/remotion/chrome-headless-shell');
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.cp(src, dest, { recursive: true });
  const p = findChrome();
  if (!p) throw new Error(`Chrome copied to ${dest} but not found at ${CHROME_REL}`);
  return p;
}

/** @type {string | null} */
let reelHash = null;
/** sha1 over every file of the reel's source (reel/), in path order. */
export async function reelSourceHash() {
  if (reelHash) return reelHash;
  const dir = path.join(ROOT, 'reel');
  const files = (await fs.readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((d) => d.isFile())
    .map((d) => path.relative(dir, path.join(d.parentPath ?? d.path, d.name)).split(path.sep).join('/'))
    .sort();
  const h = crypto.createHash('sha1');
  for (const f of files) h.update(`${f}\n`).update(await fs.readFile(path.join(dir, f))).update('\n');
  reelHash = h.digest('hex');
  return reelHash;
}

/** Where bundles live: on disk, one per reel source hash (the system temp dir is RAM on the box). */
const BUNDLES = path.join(ROOT, '.cache/reel-bundle');

/** @type {Promise<string> | null} */
let bundled = null;
/**
 * The reel/ project bundled for rendering: reused from .cache/reel-bundle/<source hash> when
 * it is there, else bundled into it (older bundles removed). Once per process.
 * @returns {Promise<string>} serveUrl
 */
export function bundleReel() {
  if (!bundled) {
    bundled = (async () => {
      const hash = await reelSourceHash();
      const outDir = path.join(BUNDLES, hash);
      if (fss.existsSync(path.join(outDir, 'index.html'))) return outDir;
      await fs.mkdir(BUNDLES, { recursive: true });
      for (const d of await fs.readdir(BUNDLES)) await fs.rm(path.join(BUNDLES, d), { recursive: true, force: true });
      const publicDir = path.join(BUNDLES, 'public');
      await fs.mkdir(publicDir, { recursive: true });
      for (const [from, to] of FONTS) await fs.copyFile(path.join(ROOT, 'node_modules', from), path.join(publicDir, to));
      const { bundle } = await import('@remotion/bundler');
      return bundle({ entryPoint: path.join(ROOT, 'reel/index.jsx'), publicDir, outDir });
    })();
    bundled.catch(() => { bundled = null; });
  }
  return bundled;
}

/**
 * Render the deck: cards, the Reel cut and the Story parts, into outDir.
 * @param {{ deck: any, outDir: string, chrome: string, serveUrl: string, logger?: any, timeoutMs?: number }} o
 * @returns {Promise<{ reel: { path: string, seconds: number }, story: { path: string, seconds: number, part: number }[], cards: { path: string, n: number, id: string }[] }>}
 */
export async function renderReel(o) {
  const { selectComposition, renderMedia, renderStill } = await import('@remotion/renderer');
  const timeoutInMilliseconds = o.timeoutMs ?? 600_000;
  const common = { serveUrl: o.serveUrl, browserExecutable: o.chrome, logLevel: /** @type {const} */ ('error'), timeoutInMilliseconds };
  const video = { codec: /** @type {const} */ ('h264'), crf: 18, pixelFormat: /** @type {const} */ ('yuv420p'), enforceAudioTrack: true };
  await fs.mkdir(o.outDir, { recursive: true });
  const pick = (/** @type {'reel'|'story'} */ cut) => selectComposition({ ...common, id: 'Reel', inputProps: { deck: o.deck, cut } });
  const [reelComp, storyComp] = [await pick('reel'), await pick('story')];
  /** @type {{ id: string, n: number, from: number, frames: number, hold: number }[]} */
  const slots = storyComp.props.slots;
  /** @type {{ part: number, from: number, frames: number }[]} */
  const parts = storyComp.props.parts;
  if (!slots?.length) throw new Error('the deck has no scenes to render');

  const cards = [];
  for (const s of slots) {
    const p = path.join(o.outDir, `story-${String(s.n).padStart(2, '0')}.png`);
    await renderStill({ ...common, composition: storyComp, inputProps: storyComp.props, frame: s.from + s.hold, output: p, imageFormat: 'png' });
    cards.push({ path: p, n: s.n, id: s.id });
  }
  const reelPath = path.join(o.outDir, 'reel.mp4');
  await renderMedia({ ...common, ...video, composition: reelComp, inputProps: reelComp.props, outputLocation: reelPath });
  const story = [];
  for (const part of parts) {
    const p = path.join(o.outDir, `story-${part.part}.mp4`);
    await renderMedia({ ...common, ...video, composition: storyComp, inputProps: storyComp.props, outputLocation: p, frameRange: [part.from, part.from + part.frames - 1] });
    story.push({ path: p, seconds: part.frames / 30, part: part.part });
  }
  return { reel: { path: reelPath, seconds: reelComp.durationInFrames / 30 }, story, cards };
}

const quiet = { logLevel: /** @type {const} */ ('error'), timeoutInMilliseconds: 600_000 };

/**
 * One group's people reel (reel/people/): the MP4, and its first frame as the poster.
 * @param {{ deck: any, video: string, poster: string, chrome: string, serveUrl: string }} o
 * @returns {Promise<{ seconds: number }>}
 */
export async function renderPeopleReel(o) {
  const { selectComposition, renderMedia, renderStill } = await import('@remotion/renderer');
  const common = { ...quiet, serveUrl: o.serveUrl, browserExecutable: o.chrome };
  const composition = await selectComposition({ ...common, id: 'People', inputProps: { deck: o.deck } });
  const inputProps = composition.props;
  await renderStill({ ...common, composition, inputProps, frame: 0, output: o.poster, imageFormat: 'jpeg', jpegQuality: 88 });
  await renderMedia({ ...common, composition, inputProps, outputLocation: o.video, codec: 'h264', crf: 20, pixelFormat: 'yuv420p', enforceAudioTrack: true });
  return { seconds: composition.durationInFrames / 30 };
}

/** One slide of the people carousel. @param {{ slide: any, output: string, chrome: string, serveUrl: string }} o */
export async function renderPeopleSlide(o) {
  const { selectComposition, renderStill } = await import('@remotion/renderer');
  const common = { ...quiet, serveUrl: o.serveUrl, browserExecutable: o.chrome };
  const composition = await selectComposition({ ...common, id: 'PeoplePost', inputProps: { slide: o.slide } });
  await renderStill({ ...common, composition, inputProps: composition.props, output: o.output, imageFormat: 'jpeg', jpegQuality: 92 });
  return {};
}
