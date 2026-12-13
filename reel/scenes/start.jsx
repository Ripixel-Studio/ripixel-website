// Scene 2, it all started. Session #1's polaroid springs in and the caption types; on beat 4
// the latest session's polaroid lands on top at a tilt and the count types in under it. A
// session without a photo is a solid tile in its sport's ink with its title, never a blank frame.
import React from 'react';
import { Img, useCurrentFrame } from 'remotion';
import { Paper, Rise, Type, Kicker, useSafe, pop, INK, PAPER, D, M } from '../motion.jsx';

const SIZE = 420;

const Snap = ({ s, at, x, y, r, from }) => {
  const f = useCurrentFrame();
  const p = pop(f, at, { damping: 12, stiffness: 110 });
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: SIZE + 32, padding: '16px 16px 64px', background: '#fff', boxShadow: '0 24px 48px rgba(23,19,17,.3)', opacity: Math.min(1, p * 3), transform: `translate(${(1 - p) * from[0]}px, ${(1 - p) * from[1]}px) rotate(${r + (1 - p) * r * 3}deg) scale(${0.85 + 0.15 * p})` }}>
      {s.photo
        ? <Img src={s.photo} style={{ width: SIZE, height: SIZE, objectFit: 'cover', display: 'block' }} />
        : <div style={{ width: SIZE, height: SIZE, background: s.ink || INK, color: PAPER, display: 'flex', alignItems: 'flex-end', padding: 28, boxSizing: 'border-box', fontFamily: D, fontSize: 64, lineHeight: 0.95, textTransform: 'uppercase', overflow: 'hidden' }}>{s.title}</div>}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: M, fontSize: 22, marginTop: 14, color: INK }}>
        <span style={{ fontWeight: 700 }}>#{s.n}</span><span>{s.date}</span>
      </div>
    </div>
  );
};

export const Start = ({ card, deck }) => {
  const safe = useSafe();
  const { first, last } = card || {};
  const top = safe.top + 220;
  const lastAt = 60; // beat 4
  return (
    <Paper blot="#D32E84">
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="It all started" at={2} size={120} />
      </div>
      {first && <Snap s={first} at={8} x={safe.left} y={top} r={-5} from={[-500, 200]} />}
      {last && last.n !== first?.n && <Snap s={last} at={lastAt} x={safe.left + safe.width - SIZE - 32} y={top + 230} r={6} from={[500, -300]} />}
      <div style={{ position: 'absolute', left: safe.left, width: safe.width, top: top + 790 }}>
        {first && <Type text={`It all started with one session: ${first.title}.`} at={20} cps={2.4} style={{ fontSize: 26, fontWeight: 700 }} />}
        {last && last.n !== first?.n && <Type text={`…${last.n.toLocaleString('en-GB')} sessions later.`} at={lastAt + 14} cps={2} style={{ fontSize: 40, fontWeight: 700, marginTop: 16 }} />}
      </div>
    </Paper>
  );
};
