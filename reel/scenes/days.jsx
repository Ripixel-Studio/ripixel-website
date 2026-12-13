// Scene 4, every single day. The year's 365 squares fill one day at a time in sport inks,
// race days pop a star, the "days moving" counter climbs with the fill, and the legend
// settles as the fill ends: no dead hold.
import React from 'react';
import { useCurrentFrame, spring } from 'remotion';
import { Paper, Rise, Kicker, useSafe, ease, INK, D, M } from '../motion.jsx';
import { FILL, dayStart } from '../layout.mjs';

const GAP = 30;

export const Days = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const months = card?.months || [];
  const colW = (safe.width - 3 * GAP) / 4;
  const cell = Math.floor((colW + 5) / 7) - 5;
  const n = months.reduce((s, m) => s + m.days.length, 0);
  let idx = 0, moving = 0;
  // each day pops in on its own clock (layout.mjs dayStart), so the last ones settle too
  const blocks = months.map((m) => m.days.map((d) => {
    const i = idx++;
    const local = f - dayStart(i, n);
    if (local > 0 && d.ink && !d.future) moving++;
    return { ...d, i, local };
  }));
  const legend = (card?.legend || []).slice(0, 7);
  const gridTop = safe.top + 250;
  return (
    <Paper blot="#2148C0">
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="Every single day" at={2} size={118} />
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginTop: 8, opacity: ease(f, 16, 26) }}>
          <span style={{ fontFamily: D, fontSize: 92, color: INK, lineHeight: 1 }}>{moving}</span>
          <span style={{ fontFamily: M, fontSize: 26, fontWeight: 700 }}>DAYS MOVING, {String(card?.outOfDays || '').toUpperCase()}</span>
        </div>
      </div>
      <div style={{ position: 'absolute', left: safe.left, top: gridTop, display: 'grid', gridTemplateColumns: `repeat(4, ${colW}px)`, columnGap: GAP, rowGap: 26 }}>
        {months.map((m, mi) => (
          <div key={mi}>
            <div style={{ fontFamily: M, fontWeight: 700, fontSize: 20, marginBottom: 6, opacity: ease(f, 8 + mi * 2, 20 + mi * 2) }}>{String(m.name).toUpperCase()}</div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(7, ${cell}px)`, gap: 5 }}>
              {Array.from({ length: m.lead || 0 }).map((_, k) => <div key={`l${k}`} />)}
              {blocks[mi].map((d) => {
                const { local } = d;
                const s = local > 0 ? spring({ frame: local * 1.1, fps: 30, config: { damping: 8, stiffness: 200 } }) : 0;
                const ghost = ease(f, 6 + mi * 2, 18 + mi * 2);
                return (
                  <div key={d.i} style={{ width: cell, height: cell, position: 'relative' }}>
                    <div style={{ position: 'absolute', inset: 0, border: d.future ? '1.5px dashed rgba(23,19,17,.35)' : '1.5px solid rgba(23,19,17,.16)', opacity: ghost }} />
                    {local > 0 && !d.future && <div style={{ position: 'absolute', inset: 0, background: d.ink || 'rgba(23,19,17,.12)', transform: `scale(${s})` }} />}
                    {d.race && local > 0 && <div style={{ position: 'absolute', inset: -8, display: 'grid', placeItems: 'center', fontSize: cell, lineHeight: 1, color: INK, transform: `scale(${spring({ frame: local * 0.9 - 2, fps: 30, config: { damping: 6, stiffness: 160 } })}) rotate(${(1 - s) * 90}deg)` }}>★</div>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: safe.left, width: safe.width, top: gridTop + 690, display: 'flex', flexWrap: 'wrap', gap: '10px 24px', fontFamily: M, fontSize: 22, fontWeight: 700 }}>
        {legend.map((l, i) => {
          const t = ease(f, FILL[1] - 6 + i * 3, FILL[1] + 8 + i * 3);
          return (
            <span key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: t, transform: `translateY(${(1 - t) * 20}px)` }}>
              <span style={{ width: 20, height: 20, background: l.ink }} />{String(l.label).toUpperCase()} {l.n}
            </span>
          );
        })}
      </div>
    </Paper>
  );
};
