// Scene 8, personal bests. One big riso star splits into a swarm that flies onto the PB
// total, the digits drawn as a dot matrix of stars (points sampled from the digits rendered
// once to a canvas); a blue shockwave rings out as they land, then the biggest leap types
// in and up to three progressions draw as step lines.
import React, { useState, useEffect } from 'react';
import { useCurrentFrame, spring, interpolate, random, delayRender, continueRender } from 'remotion';
import { Paper, Rise, Type, Kicker, useSafe, ease, INK, YEL, BLU, MAG, D, M } from '../motion.jsx';

const GRID = 15, FONT = 380, BOX_H = 400;
const LAND = 90; // beat 6
const STAR = 'M0,-1 L0.29,-0.4 L0.95,-0.31 L0.48,0.15 L0.59,0.81 L0,0.5 L-0.59,0.81 L-0.48,0.15 L-0.95,-0.31 L-0.29,-0.4 Z';

/** Points on a GRID lattice inside the text, drawn in Anton at FONT px in a w×BOX_H box. */
function sample(text, w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = BOX_H;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.textBaseline = 'middle';
  let size = FONT;
  g.font = `${size}px Anton`;
  while (g.measureText(text).width > w - 20 && size > 80) { size -= 10; g.font = `${size}px Anton`; }
  g.fillText(text, 0, BOX_H / 2 + size * 0.04);
  const px = g.getImageData(0, 0, w, BOX_H).data;
  const pts = [];
  for (let y = GRID / 2; y < BOX_H; y += GRID) for (let x = GRID / 2; x < w; x += GRID) if (px[(Math.floor(y) * w + Math.floor(x)) * 4 + 3] > 128) pts.push([x, y]);
  return pts;
}

const Step = ({ l, at, width }) => {
  const f = useCurrentFrame();
  const t = ease(f, at, at + 26);
  const id = `step-${l.name.replace(/\W/g, '')}`;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, opacity: ease(f, at - 4, at + 4) }}>
      <svg width={180} height={72} viewBox={`0 0 ${l.w} ${l.h}`} preserveAspectRatio="none" style={{ flex: 'none', overflow: 'visible' }}>
        <defs><clipPath id={id}><rect x={-5} y={-20} width={t * (l.w + 10)} height={l.h + 40} /></clipPath></defs>
        <path d={l.d} clipPath={`url(#${id})`} fill="none" stroke={INK} strokeWidth={4} vectorEffect="non-scaling-stroke" />
        {(l.dots || []).map((d, i) => (d.x <= t * l.w ? <circle key={i} cx={d.x} cy={d.y} r={7} fill={i === l.dots.length - 1 ? MAG : INK} vectorEffect="non-scaling-stroke" /> : null))}
      </svg>
      <div style={{ width: width - 200, minWidth: 0 }}>
        <div style={{ fontFamily: M, fontWeight: 700, fontSize: 22, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.name.toUpperCase()} <span style={{ fontWeight: 400 }}>· {l.metric}</span></div>
        <div style={{ fontFamily: D, fontSize: 46, lineHeight: 1.1 }}>{l.from} → {l.to} <span style={{ fontFamily: M, fontSize: 22, color: MAG, fontWeight: 700 }}>{l.change}</span></div>
      </div>
    </div>
  );
};

export const Pbs = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const total = String(card?.total ?? '');
  const [pts, setPts] = useState(null);
  const [handle] = useState(() => delayRender('pb digits'));
  useEffect(() => {
    document.fonts.load(`${FONT}px Anton`).then(() => { setPts(sample(total, safe.width)); continueRender(handle); });
  }, [total, safe.width, handle]);
  const top = safe.top + 190;
  // the swarm's centre: the middle of the digits (drawn left-aligned), the box's until sampled
  const xs = pts?.length ? pts.map((q) => q[0]) : [safe.width];
  const cx = pts?.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : safe.width / 2, cy = BOX_H / 2;
  const big = interpolate(f, [4, 14, 22, 26], [0, 1.08, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const ring = interpolate(f, [LAND, LAND + 26], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const lines = (card?.lines || []).slice(0, 3);
  return (
    <Paper blot={BLU}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="Personal bests" at={2} size={120} />
      </div>
      <svg width={safe.width} height={BOX_H} style={{ position: 'absolute', left: safe.left, top, overflow: 'visible' }}>
        {ring > 0 && ring < 1 && <circle cx={cx} cy={cy} r={60 + ring * 620} fill="none" stroke={BLU} strokeWidth={22 * (1 - ring) + 2} opacity={1 - ring} />}
        {big > 0 && <path d={STAR} transform={`translate(${cx},${cy}) scale(${big * 170}) rotate(${f * 2})`} fill={YEL} stroke={INK} strokeWidth={0.04} />}
        {pts && f >= 22 && pts.map(([x, y], i) => {
          const start = 22 + (i % 24) * 1.2;
          const s = spring({ frame: f - start, fps: 30, config: { damping: 13, stiffness: 70, mass: 0.8 } });
          const a = random(`a${i}`) * Math.PI * 2, d = 120 + random(`d${i}`) * 520;
          const sx = cx + Math.cos(a) * d, sy = cy + Math.sin(a) * d;
          const px = sx + (x - sx) * s, py = sy + (y - sy) * s;
          const land = f >= LAND ? 1 + 0.35 * Math.max(0, 1 - (f - LAND) / 10) : 1;
          const tr = `translate(${px},${py}) scale(${(GRID * 0.66) * land}) rotate(${(1 - s) * 200})`;
          return (
            <g key={i} opacity={Math.min(1, (f - start) / 4)}>
              <path d={STAR} transform={`translate(3,2) ${tr}`} fill={MAG} opacity={0.8} style={{ mixBlendMode: 'multiply' }} />
              <path d={STAR} transform={tr} fill={YEL} />
            </g>
          );
        })}
      </svg>
      <div style={{ position: 'absolute', left: safe.left, top: top + BOX_H + 6, width: safe.width }}>
        <Type text={`PBS BROKEN · ${card?.quip || ''}`.toUpperCase()} at={LAND + 6} cps={2.4} style={{ fontSize: 24, fontWeight: 700 }} />
        {card?.biggest && <Type text={`Biggest leap: ${card.biggest.name}, ${card.biggest.from} → ${card.biggest.to} (+${card.biggest.pct.replace(/^\+/, '')})`} at={LAND + 22} cps={2.6} style={{ fontSize: 24, marginTop: 14, color: MAG, fontWeight: 700 }} />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22, marginTop: 34 }}>
          {lines.map((l, i) => <Step key={i} l={l} at={LAND + 40 + i * 14} width={safe.width} />)}
        </div>
      </div>
    </Paper>
  );
};
