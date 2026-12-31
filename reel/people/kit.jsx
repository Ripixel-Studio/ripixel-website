// The people reels' kit: photos framed on the people in them, titles in a group's two inks,
// slabs, and the group-coloured wipe. The paper, type and easing are the stats reel's.
import React from 'react';
import { AbsoluteFill, Img, staticFile, useCurrentFrame, interpolate, Easing } from 'remotion';
import { ease, pop, INK, PAPER, D, M } from '../motion.jsx';
import { frame, fitSize } from './layout.mjs';

/** Clear of Instagram's Reel buttons and caption. */
export const S = { top: 250, bottom: 1500, left: 70, right: 140, w: 870 };
export const src = (name) => staticFile(`people/${name}`);

/** A photo filling a box, the people in the middle of it. `small` uses the light copy. */
export const Photo = ({ p, w, h, fill, max, cy, small = false, zoom = 1, style, children }) => {
  const at = frame(p, w, h, { fill, max, cy });
  return (
    <div style={{ position: 'relative', width: w, height: h, overflow: 'hidden', background: INK, ...style }}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${zoom})`, transformOrigin: '50% 42%' }}>
        <Img src={src(small ? p.sm : p.src)} style={{ position: 'absolute', maxWidth: 'none', ...at }} />
      </div>
      {children}
    </div>
  );
};

/** The photo on white card, zine style. */
export const Print = ({ p, w, h, r = 0, pad = 14, foot = 0, label, small = true, style, fill, max }) => (
  <div style={{ width: w, background: '#fff', padding: pad, paddingBottom: pad + foot, boxShadow: '0 14px 34px rgba(23,19,17,.34)', transform: `rotate(${r}deg)`, boxSizing: 'border-box', ...style }}>
    <Photo p={p} w={w - pad * 2} h={h} small={small} fill={fill} max={max} />
    {label ? <div style={{ fontFamily: M, fontWeight: 700, fontSize: 24, marginTop: 10, color: INK, whiteSpace: 'nowrap', overflow: 'hidden' }}>{label}</div> : null}
  </div>
);

/** Anton in the group's two inks, out of register until it settles. */
export const Title = ({ text, a, b, size, at = 0, width = S.w, lines = 1, color = INK, settled = false, style }) => {
  const f = useCurrentFrame();
  const s = settled ? 1 : ease(f, at, at + 18);
  const z = size || fitSize(text, width, 190, lines);
  const reg = interpolate(s, [0, 1], [70, 7]) * (z / 160);
  const layer = (c, dx, dy, blend) => <div style={{ position: 'absolute', left: dx, top: dy, width, color: c, mixBlendMode: blend }}>{text}</div>;
  return (
    <div style={{ position: 'relative', width, fontFamily: D, fontSize: z, lineHeight: 1.02, textTransform: 'uppercase', opacity: settled ? 1 : Math.min(1, s * 3), ...style }}>
      {layer(b, reg, reg * 0.5, 'normal')}
      {layer(a, reg * 0.45, reg * 0.2, 'normal')}
      <div style={{ position: 'relative', color, width }}>{text}</div>
    </div>
  );
};

/** A line on a slab of ink that wipes open. */
export const Slab = ({ text, at = 0, bg = INK, color = PAPER, size = 40, mono = false, r = 0, style }) => {
  const f = useCurrentFrame();
  const t = ease(f, at, at + 12);
  return (
    <div style={{ display: 'inline-block', background: bg, color, fontFamily: mono ? M : D, fontWeight: mono ? 700 : 400, fontSize: size, lineHeight: 1.1, padding: mono ? '8px 16px' : '10px 20px 4px', textTransform: mono ? 'none' : 'uppercase', whiteSpace: 'nowrap', clipPath: `inset(-10% ${(1 - t) * 100}% -10% 0)`, transform: `rotate(${r}deg)`, ...style }}>{text}</div>
  );
};

/** Halftone dots in an ink, for a corner. */
export const Dots = ({ ink, at = '85% 12%', size = 45, opacity = 0.3 }) => <AbsoluteFill style={{ backgroundImage: `radial-gradient(${ink} 30%, transparent 32%)`, backgroundSize: '20px 20px', opacity, WebkitMaskImage: `radial-gradient(circle at ${at}, black 0, transparent ${size}%)`, maskImage: `radial-gradient(circle at ${at}, black 0, transparent ${size}%)` }} />;

/** The cut between scenes: two slabs in the group's inks. */
export const Cut = ({ at, a, b, dir = 1 }) => {
  const f = useCurrentFrame();
  if (f < at - 13 || f > at + 16) return null;
  const io = { easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
  const one = interpolate(f, [at - 12, at, at + 12], [-1, 0, 1], io) * dir;
  const two = interpolate(f, [at - 9, at + 3, at + 15], [-1, 0, 1], io) * dir;
  const slab = (c, t) => <div style={{ position: 'absolute', top: 0, bottom: 0, left: '-25%', width: '150%', background: c, transform: `translateX(${t * 100}%) skewX(-8deg)` }} />;
  return <>{slab(b, two)}{slab(a, one)}</>;
};

/** A round sticker that slaps on. */
export const Sticker = ({ big, small, at = 0, bg, color = INK, size = 230, style, settled = false }) => {
  const f = useCurrentFrame();
  const s = settled ? 1 : pop(f, at, { damping: 9, stiffness: 170 });
  return (
    <div style={{ position: 'absolute', width: size, height: size, borderRadius: '50%', background: bg, color, border: `5px solid ${INK}`, display: 'grid', placeItems: 'center', textAlign: 'center', boxSizing: 'border-box', transform: `rotate(${-11 + (1 - s) * 50}deg) scale(${s})`, ...style }}>
      <div><div style={{ fontFamily: D, fontSize: size * 0.4, lineHeight: 1 }}>{big}</div><div style={{ fontFamily: M, fontWeight: 700, fontSize: size * 0.1, textTransform: 'uppercase', marginTop: 4 }}>{small}</div></div>
    </div>
  );
};
