// Scene 10, the awards. Four award cards flip in on Y in a 2×2 grid, six frames apart; each
// value counts (or types) once its card faces front.
import React from 'react';
import { useCurrentFrame, interpolate, Easing } from 'remotion';
import { Paper, Rise, Type, Kicker, useSafe, countTo, ease, INK, MAG, PAPER, YEL, BLU, D, M } from '../motion.jsx';

const INKS = [YEL, MAG, BLU, YEL];
/** The mono and display faces have no emoji; drop pictographs (and the space after them). */
const plain = (s) => String(s ?? '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]+\s*/gu, '').trim();

const Award = ({ a, i, at, w, h }) => {
  const f = useCurrentFrame();
  const r = interpolate(f, [at, at + 18], [90, 0], { easing: Easing.out(Easing.back(1.4)), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const front = f >= at + 10;
  const t = ease(f, at + 12, at + 40);
  const numeric = /^\d/.test(a.value) && !a.value.includes(':'); // a clock time (04:58) types, it doesn't count
  const value = numeric ? countTo(a.value, t) : a.value;
  const dark = INKS[i % 4] === BLU || INKS[i % 4] === MAG;
  return (
    <div style={{ perspective: 1400, width: w, height: h }}>
      <div style={{ width: w, height: h, boxSizing: 'border-box', padding: 26, background: PAPER, border: `4px solid ${INK}`, boxShadow: `10px 10px 0 ${INKS[i % 4]}`, transform: `rotateY(${r}deg)`, transformOrigin: i % 2 ? 'right center' : 'left center', opacity: f >= at ? 1 : 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div><span style={{ background: INKS[i % 4], color: dark ? PAPER : INK, fontFamily: M, fontWeight: 700, fontSize: 18, letterSpacing: 2, padding: '5px 10px', display: 'inline-block', transform: 'rotate(-2deg)' }}>{a.stamp}</span></div>
        <div>
          <div style={{ fontFamily: M, fontWeight: 700, fontSize: 20, marginBottom: 6 }}>{plain(a.title).toUpperCase()}</div>
          <div style={{ fontFamily: D, fontSize: 84, lineHeight: 1, whiteSpace: 'nowrap', opacity: front ? 1 : 0 }}>{numeric ? value : <Type text={a.value} at={at + 12} cps={1.2} style={{ fontFamily: D, fontSize: 84, letterSpacing: 0 }} />}</div>
          <div style={{ fontFamily: M, fontSize: 17, marginTop: 8, height: 44, overflow: 'hidden', opacity: ease(f, at + 26, at + 34) }}>{plain(a.sub)}</div>
        </div>
      </div>
    </div>
  );
};

export const Awards = ({ card, deck }) => {
  const safe = useSafe();
  const awards = (card?.awards || []).slice(0, 4);
  const gap = 30;
  const w = (safe.width - gap) / 2, h = 400;
  return (
    <Paper blot={YEL}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="The awards" at={2} size={130} />
        <Type text="presented to the only entrant" at={14} cps={2.6} style={{ fontSize: 24, marginTop: 10 }} />
      </div>
      <div style={{ position: 'absolute', left: safe.left, top: safe.top + 260, display: 'grid', gridTemplateColumns: `${w}px ${w}px`, gap }}>
        {awards.map((a, i) => <Award key={i} a={a} i={i} at={22 + i * 6} w={w} h={h} />)}
      </div>
    </Paper>
  );
};
