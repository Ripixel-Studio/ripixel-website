// Scene 9, the mix. The sports' bars grow from nothing, in A–Z order, their counts counting
// with them; on beat 6 they shuffle into rank order on a spring.
import React from 'react';
import { useCurrentFrame, spring } from 'remotion';
import { Paper, Rise, Type, Kicker, useSafe, ease, INK, M, D } from '../motion.jsx';

const ROW = 150, SORT = 90;

export const Mix = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const bars = (card?.bars || []).slice(0, 6);
  const max = Math.max(1, ...bars.map((b) => b.n));
  const abc = [...bars].sort((a, b) => a.label.localeCompare(b.label));
  const ranked = [...bars].sort((a, b) => b.n - a.n);
  const s = spring({ frame: f - SORT, fps: 30, config: { damping: 12, stiffness: 90 } });
  const top = safe.top + 260;
  const barMax = safe.width - 150;
  return (
    <Paper blot="#F2C13C">
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="The mix" at={2} size={130} />
        <Type text="days of the year, by what got done" at={14} cps={2.6} style={{ fontSize: 24, marginTop: 10 }} />
      </div>
      {bars.map((b, i) => {
        const y = (abc.indexOf(b) * (1 - s) + ranked.indexOf(b) * s) * ROW;
        const at = 16 + abc.indexOf(b) * 4;
        const g = ease(f, at, at + 40);
        return (
          <div key={b.label} style={{ position: 'absolute', left: safe.left, top: top + y, width: safe.width }}>
            <div style={{ fontFamily: M, fontWeight: 700, fontSize: 26, marginBottom: 8, opacity: ease(f, at, at + 8) }}>{b.label.toUpperCase()}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <div style={{ height: 70, width: Math.max(4, (b.n / max) * barMax * g), background: b.ink, border: `3px solid ${INK}`, boxSizing: 'border-box' }} />
              <div style={{ fontFamily: D, fontSize: 64, lineHeight: 1 }}>{Math.round(b.n * g)}</div>
            </div>
          </div>
        );
      })}
    </Paper>
  );
};
