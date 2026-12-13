// The year reel's shared look and motion: the riso zine palette, the paper, and the moves
// every scene uses (words rising, mono typing, numbers counting in misregistered inks, the
// ink wipe). Ported from the spike (reel/spike-reference.jsx) that James signed off.
import React, { createContext, useContext } from 'react';
import { AbsoluteFill, useCurrentFrame, interpolate, interpolateColors, spring, Easing, staticFile, delayRender, continueRender } from 'remotion';

// ---- fonts (bundled into publicDir by tasks/fitness-year-reel.mjs) ---------------------
const fontHandle = delayRender('fonts');
Promise.all([
  new FontFace('Anton', `url(${staticFile('anton-400.woff2')})`).load(),
  new FontFace('JBM', `url(${staticFile('jbm-400.woff2')})`, { weight: '400' }).load(),
  new FontFace('JBM', `url(${staticFile('jbm-700.woff2')})`, { weight: '700' }).load(),
]).then((fs) => { fs.forEach((f) => document.fonts.add(f)); continueRender(fontHandle); })
  .catch(() => continueRender(fontHandle));

// ---- palette and type -----------------------------------------------------------------
export const PAPER = '#F5EFDF', INK = '#171311', YEL = '#F2C13C', MAG = '#D32E84', BLU = '#2148C0', SOFT = '#6B6259';
export const D = 'Anton, Impact, sans-serif', M = 'JBM, ui-monospace, monospace';
export const W = 1080, H = 1920;

// ---- easing ---------------------------------------------------------------------------
/** Fast, then a long settle: the curve behind every entrance. */
export const OUT = Easing.bezier(0.16, 1, 0.3, 1);
/** 0→1 between frames a and b on the OUT curve (or from→to), clamped. */
export const ease = (f, a, b, from = 0, to = 1) => interpolate(f, [a, b], [from, to], { easing: OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
export const pop = (f, at, config = { damping: 12, stiffness: 140 }) => spring({ frame: f - at, fps: 30, config });

// ---- the two cuts ---------------------------------------------------------------------
/**
 * Where a scene may put things. Reel: Instagram's Reel UI covers the top 250, the bottom
 * 420 (caption, buttons) and the right 140 (icons), and there is no link band. Story: the
 * band sits at y 1546, so content stays above 1530, with the kicker at the top.
 */
export const SAFE = {
  reel: { top: 250, bottom: 1500, left: 70, right: 140, band: false },
  story: { top: 300, bottom: 1530, left: 70, right: 70, band: true },
};
const SafeCtx = createContext(SAFE.story);
export const SafeProvider = ({ cut, children }) => <SafeCtx.Provider value={SAFE[cut] || SAFE.story}>{children}</SafeCtx.Provider>;
/** @returns {{ top: number, bottom: number, left: number, right: number, band: boolean, width: number, height: number }} */
export const useSafe = () => { const s = useContext(SafeCtx); return { ...s, width: W - s.left - s.right, height: s.bottom - s.top }; };

// ---- pieces ---------------------------------------------------------------------------
/** Paper, its grain, and a halftone blot in one corner. */
export const Paper = ({ dark = false, blot = YEL, children }) => (
  <AbsoluteFill style={{ background: dark ? INK : PAPER }}>
    <AbsoluteFill style={{ backgroundImage: `radial-gradient(${blot} 28%, transparent 30%)`, backgroundSize: '18px 18px', opacity: dark ? 0.32 : 0.22, WebkitMaskImage: 'radial-gradient(circle at 85% 12%, black 0, transparent 38%)', maskImage: 'radial-gradient(circle at 85% 12%, black 0, transparent 38%)' }} />
    {children}
  </AbsoluteFill>
);

/** Words rise in one at a time (Anton, upper case). */
export const Rise = ({ text, at = 0, gap = 4, size = 120, color = INK, style }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ fontFamily: D, fontSize: size, lineHeight: 0.92, color, textTransform: 'uppercase', ...style }}>
      {String(text).split(' ').map((w, i) => {
        const t = ease(f, at + i * gap, at + i * gap + 14);
        return <span key={i} style={{ display: 'inline-block', marginRight: size * 0.22, opacity: t, transform: `translateY(${(1 - t) * size * 0.5}px)`, filter: `blur(${(1 - t) * 6}px)` }}>{w}</span>;
      })}
    </div>
  );
};

/** Mono text that types itself, with a blinking cursor while it types. */
export const Type = ({ text, at = 0, cps = 1.6, style }) => {
  const f = useCurrentFrame();
  const s = String(text ?? '');
  if (f < at) return <div style={{ fontFamily: M, fontSize: 28, color: INK, ...style, visibility: 'hidden' }}>{s || ' '}</div>;
  const n = Math.max(0, Math.floor((f - at) * cps));
  return (
    <div style={{ fontFamily: M, fontSize: 28, letterSpacing: 1, color: INK, ...style }}>
      {s.slice(0, n)}<span style={{ opacity: n < s.length && f % 8 < 4 ? 1 : 0 }}>▌</span>
    </div>
  );
};

/**
 * A display string counted up from zero, keeping its own shape: "5,510" counts with the
 * comma, "18.4" with one decimal; anything that is not a number shows as it is.
 */
export function countTo(display, t) {
  const s = String(display ?? '');
  const m = s.match(/^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/);
  if (!m) return s;
  const raw = m[2].replace(/,/g, '');
  const value = Number(raw);
  if (!Number.isFinite(value)) return s;
  const decimals = raw.includes('.') ? raw.split('.')[1].length : 0;
  const v = value * Math.min(1, Math.max(0, t));
  const body = decimals ? v.toFixed(decimals) : String(Math.round(v));
  const withCommas = m[2].includes(',') ? Number(body).toLocaleString('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : body;
  return `${m[1]}${withCommas}${m[3]}`;
}

/** A big number in two misregistered inks that slide into register as it counts, then pops. */
export const InkNumber = ({ display, unit = '', at = 0, dur = 34, size = 200, color = INK, count = true }) => {
  const f = useCurrentFrame();
  const t = ease(f, at, at + dur);
  const reg = interpolate(t, [0, 1], [40, 7]) * (size / 200);
  const p = pop(f, at + dur, { damping: 9, stiffness: 180 });
  const s = 1 + 0.06 * Math.sin(Math.min(1, p) * Math.PI);
  const txt = count ? countTo(display, t) : String(display);
  const u = unit ? <span style={{ fontSize: size * 0.35, marginLeft: size * 0.03 }}>{unit}</span> : null;
  const layer = (c, dx, dy, op) => <div style={{ position: 'absolute', left: dx, top: dy, color: c, opacity: op, mixBlendMode: 'multiply', whiteSpace: 'nowrap' }}>{txt}{u}</div>;
  return (
    <div style={{ position: 'relative', fontFamily: D, fontSize: size, lineHeight: 1, height: size, whiteSpace: 'nowrap', transform: `scale(${s})`, transformOrigin: 'left center', opacity: ease(f, at, at + 6) }}>
      {layer(MAG, reg, reg * 0.5, 0.85)}
      {layer(BLU, -reg * 0.6, -reg * 0.3, 0.5)}
      <div style={{ position: 'relative', color, whiteSpace: 'nowrap' }}>{txt}{u}</div>
    </div>
  );
};

/** The year (or any short word) in three inks: blue and magenta slide into register over yellow. */
export const YearInk = ({ text, at = 0, size = 280, settled = false }) => {
  const f = useCurrentFrame();
  const s = settled ? 1 : pop(f, at, { damping: 11, stiffness: 90 });
  const reg = interpolate(s, [0, 1], [120, 9]) * (size / 280);
  const base = { position: 'absolute', left: 0, top: 0, fontFamily: D, fontSize: size, lineHeight: 1, mixBlendMode: 'multiply', whiteSpace: 'nowrap' };
  return (
    <div style={{ position: 'relative', height: size, opacity: settled ? 1 : Math.min(1, s * 2) }}>
      <div style={{ ...base, color: BLU, left: -reg, top: reg * 0.3 }}>{text}</div>
      <div style={{ ...base, color: MAG, left: reg, top: -reg * 0.3 }}>{text}</div>
      <div style={{ ...base, color: YEL, mixBlendMode: 'normal', WebkitTextStroke: `${Math.max(3, size / 46)}px ${INK}` }}>{text}</div>
    </div>
  );
};

/** The link band (Story cut only), fixed over every scene. */
export const Band = ({ link, pulseAt = -1 }) => {
  const f = useCurrentFrame();
  const p = pulseAt >= 0 ? interpolate(f, [pulseAt, pulseAt + 8, pulseAt + 22], [0, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0;
  return (
  <div style={{ position: 'absolute', left: 0, right: 0, top: 1546, height: 104, background: p > 0 ? interpolateColors(p, [0, 1], [YEL, MAG]) : YEL, transform: `scale(${1 + 0.04 * p})`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 70px', fontFamily: M, color: INK }}>
    <div><div style={{ fontSize: 20, letterSpacing: 3 }}>READ THE WHOLE ISSUE</div><div style={{ fontSize: 32, fontWeight: 700 }}>{link}</div></div>
    <div style={{ width: 60, height: 60, borderRadius: 30, background: INK, color: YEL, display: 'grid', placeItems: 'center', fontSize: 34, transform: `translateX(${p * 14}px)` }}>→</div>
  </div>
  );
};

/** The Story cut's running head: the issue and the card's number. Nothing in the Reel cut. */
export const Kicker = ({ year, n, outOf, dark = false }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  if (!safe.band) return null;
  return (
    <div style={{ position: 'absolute', left: safe.left, right: safe.right, top: 230, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: M, opacity: ease(f, 0, 10) }}>
      <span style={{ background: dark ? PAPER : INK, color: dark ? INK : PAPER, padding: '6px 12px', fontSize: 24, letterSpacing: 3 }}>YEAR IN REVIEW · {year}</span>
      <span style={{ fontSize: 34, fontWeight: 700, color: dark ? PAPER : INK }}>{String(n).padStart(2, '0')} / {String(outOf).padStart(2, '0')}</span>
    </div>
  );
};

/** The ink wipe between scenes: a yellow slab and a magenta one sweep across, centred on `at`. */
export const Wipe = ({ at, dir = 1 }) => {
  const f = useCurrentFrame();
  const io = { easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
  const a = interpolate(f, [at - 12, at, at + 12], [-1, 0, 1], io) * dir;
  const b = interpolate(f, [at - 9, at + 3, at + 15], [-1, 0, 1], io) * dir;
  if (f < at - 13 || f > at + 16) return null;
  return (<>
    <div style={{ position: 'absolute', top: 0, bottom: 0, left: '-25%', width: '150%', background: MAG, transform: `translateX(${b * 100}%) skewX(-8deg)` }} />
    <div style={{ position: 'absolute', top: 0, bottom: 0, left: '-25%', width: '150%', background: YEL, transform: `translateX(${a * 100}%) skewX(-8deg)` }} />
  </>);
};
