// Scene 11, off the clock: the back pages, ink with the cream text inverted. The numbers
// count up in two columns, then "Saw:" types the gigs and shows one after another.
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { Paper, Rise, Type, Kicker, InkNumber, useSafe, ease, PAPER, YEL, MAG, M } from '../motion.jsx';

export const Offclock = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const nums = (card?.numbers || []).slice(0, 6);
  const saw = (card?.saw || []).slice(0, 6);
  const colW = (safe.width - 30) / 2;
  const rows = Math.ceil(nums.length / 2);
  const sawTop = safe.top + 250 + rows * 190 + 20;
  const sawAt = 30 + nums.length * 8 + 20;
  return (
    <Paper dark blot={MAG}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} dark />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="Off the clock" at={2} size={130} color={PAPER} />
        <Type text="the hours in between" at={14} cps={2.6} style={{ fontSize: 24, marginTop: 10, color: YEL }} />
      </div>
      <div style={{ position: 'absolute', left: safe.left, top: safe.top + 250, display: 'grid', gridTemplateColumns: `${colW}px ${colW}px`, columnGap: 30, rowGap: 40 }}>
        {nums.map((n, i) => (
          <div key={n.key}>
            <InkNumber display={n.display} at={24 + i * 8} dur={30} size={110} color={PAPER} />
            <Type text={n.label.toUpperCase()} at={32 + i * 8} cps={2.4} style={{ fontSize: 22, fontWeight: 700, color: PAPER, marginTop: 6 }} />
          </div>
        ))}
      </div>
      {saw.length > 0 && (
        <div style={{ position: 'absolute', left: safe.left, top: sawTop, width: safe.width, fontFamily: M, color: PAPER }}>
          <div style={{ display: 'inline-block', background: YEL, color: '#171311', fontWeight: 700, fontSize: 22, letterSpacing: 3, padding: '4px 12px', opacity: ease(f, sawAt - 6, sawAt) }}>SAW IT LIVE</div>
          {saw.map((s, i) => <Type key={i} text={`→ ${s}`} at={sawAt + 4 + i * 12} cps={2.6} style={{ fontSize: 28, fontWeight: 700, color: PAPER, marginTop: 10 }} />)}
        </div>
      )}
    </Paper>
  );
};
