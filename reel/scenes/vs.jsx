// On last year (tasks/fitness-year-vs.mjs): the year's standout gains over the one before.
// Each gain slides in from the right on a spring, its figure counting up in its sport's ink
// as the misregistered copies slide into register, a ▲ stamped on its corner, the words
// rising and the before → after typing out. Every row has landed by frame ~135 (4.5 s);
// the rest of the scene is for reading.
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { Paper, Rise, Type, Kicker, useSafe, ease, pop, countTo, INK, MAG, BLU, YEL, PAPER, D, M } from '../motion.jsx';

/** Light inks (yellow, lilac) need an ink outline to read on paper. */
const light = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return false; const n = parseInt(m[1], 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; };

const Row = ({ x, i, at, width, h }) => {
  const f = useCurrentFrame();
  const s = pop(f, at, { damping: 13, stiffness: 120 });
  const t = ease(f, at + 4, at + 30);
  const reg = (1 - t) * 18;
  const stamp = pop(f, at + 20, { damping: 8, stiffness: 200 });
  const ink = x.ink || MAG;
  const big = countTo(x.big, t);
  const layer = (c, dx, dy, op) => <div style={{ position: 'absolute', left: dx, top: dy, color: c, opacity: op, mixBlendMode: 'multiply' }}>{big}</div>;
  return (
    <div style={{ position: 'relative', width, height: h - 16, display: 'flex', alignItems: 'center', gap: 22, padding: '0 26px', boxSizing: 'border-box',
      background: PAPER, border: `3px solid ${INK}`, boxShadow: `7px 7px 0 ${ink}`,
      transform: `translateX(${(1 - s) * 1300}px) rotate(${(i % 2 ? 0.8 : -0.8) * s}deg)`, opacity: f >= at ? 1 : 0 }}>
      <div style={{ position: 'relative', flex: 'none', width: 330, fontFamily: D, fontSize: Math.min(104, h * 0.68) * (x.big.length > 5 ? 0.72 : 1), lineHeight: 1, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
        {layer(MAG, reg, reg * 0.5, 0.7)}
        {layer(BLU, -reg * 0.6, -reg * 0.3, 0.45)}
        <div style={{ position: 'relative', color: ink, WebkitTextStroke: light(ink) ? `2.5px ${INK}` : undefined }}>{big}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <Rise text={x.what} at={at + 8} gap={3} size={Math.min(46, h * 0.3)} />
        <Type text={x.detail} at={at + 18} cps={2.6} style={{ fontSize: 24, marginTop: 6, opacity: 0.8 }} />
      </div>
      <div style={{ position: 'absolute', right: -16, top: -18, width: 46, height: 46, borderRadius: 23, background: ink, color: PAPER, border: `3px solid ${INK}`,
        display: 'grid', placeItems: 'center', fontFamily: M, fontSize: 20, transform: `scale(${stamp}) rotate(${(1 - stamp) * -120}deg)` }}>▲</div>
    </div>
  );
};

export const Vs = ({ card, deck }) => {
  const safe = useSafe();
  const items = (card?.items || []).slice(0, 6);
  const top = safe.top + 250;
  const h = Math.min(175, Math.floor((safe.bottom - top - 16) / Math.max(1, items.length)));
  return (
    <Paper blot={YEL}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text={`On ${card.year}`} at={2} size={130} />
        <Type text="THE BIG JUMPS ON LAST YEAR" at={12} cps={2.6} style={{ fontSize: 24, fontWeight: 700, marginTop: 8 }} />
      </div>
      <div style={{ position: 'absolute', left: safe.left, top, width: safe.width }}>
        {items.map((x, i) => <div key={i} style={{ height: h }}><Row x={x} i={i} at={24 + i * 16} width={safe.width - 16} h={h} /></div>)}
      </div>
    </Paper>
  );
};
