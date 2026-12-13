// Scene 12, the next issue. Next year slides into register in its three inks, the races
// already booked slide in beneath; the Story cut's link band pulses (reel/index.jsx), the
// Reel cut (no band) shows the link as text with "link in bio".
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { Paper, Rise, Type, Kicker, YearInk, useSafe, ease, INK, MAG, D, M } from '../motion.jsx';

export const Next = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const rows = (card?.upcoming || []).slice(0, 4);
  return (
    <Paper blot={MAG}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="Next issue" at={2} size={110} />
      </div>
      <div style={{ position: 'absolute', left: safe.left - 6, top: safe.top + 150 }}>
        <YearInk text={String(card?.nextYear ?? deck.year + 1)} size={300} at={12} />
      </div>
      <div style={{ position: 'absolute', left: safe.left, top: safe.top + 500, width: safe.width }}>
        {rows.length > 0 && <Type text="ALREADY BOOKED" at={34} cps={2.4} style={{ fontSize: 24, fontWeight: 700 }} />}
        {rows.map((r, i) => {
          const t = ease(f, 40 + i * 7, 58 + i * 7);
          return (
            <div key={i} style={{ display: 'flex', gap: 22, alignItems: 'baseline', borderBottom: `2px solid ${INK}`, padding: '16px 0', opacity: t, transform: `translateX(${(1 - t) * 300}px)` }}>
              <span style={{ fontFamily: D, fontSize: 44, width: 160, flex: 'none' }}>{r.date.toUpperCase()}</span>
              <span style={{ fontFamily: M, fontWeight: 700, fontSize: 24, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.title}</span>
            </div>
          );
        })}
      </div>
      {!safe.band && (
        <div style={{ position: 'absolute', left: safe.left, width: safe.width, top: safe.bottom - 130, fontFamily: M, color: INK, opacity: ease(f, 80, 92) }}>
          <div style={{ fontSize: 22, letterSpacing: 3 }}>READ THE WHOLE ISSUE</div>
          <div style={{ fontSize: 30, fontWeight: 700, marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{deck.link}</div>
          <div style={{ display: 'inline-block', marginTop: 10, background: MAG, color: '#fff', fontWeight: 700, fontSize: 22, letterSpacing: 2, padding: '4px 12px' }}>LINK IN BIO</div>
        </div>
      )}
    </Paper>
  );
};
