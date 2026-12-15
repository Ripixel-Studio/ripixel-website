// Scene 3, the numbers. Round one: the first four count up big, one under another, their
// labels and quips typing in. Then they shrink into the left column of a 2×4 grid while the
// other four count in on the right. The hold frame shows all eight, as the old card did.
import React from 'react';
import { useCurrentFrame, interpolate } from 'remotion';
import { Paper, Rise, Type, Kicker, InkNumber, useSafe, ease, SOFT } from '../motion.jsx';

const ROW = 250, BIG = 150, SMALL = 110;
const SHRINK = [120, 150]; // frames: round one becomes the grid's left column

const Stat = ({ n, at, size, quipWidth, quipSize }) => (
  <div>
    <InkNumber display={n.display} unit={n.unit && n.unit.length <= 3 ? n.unit : ''} at={at} dur={30} size={size} />
    <div style={{ display: 'flex', gap: 14, alignItems: 'baseline', marginTop: 6 }}>
      <Type text={`${n.unit && n.unit.length > 3 ? `${n.unit} ` : ''}${n.label}`.toUpperCase()} at={at + 10} cps={2.2} style={{ fontWeight: 700, fontSize: 24, whiteSpace: 'nowrap' }} />
    </div>
    {n.quip && <Type text={n.quip} at={at + 18} cps={2.8} style={{ fontSize: quipSize, color: SOFT, maxWidth: quipWidth, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} />}
  </div>
);

export const Numbers = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const nums = (card?.numbers || []).slice(0, 8);
  const two = nums.length > 4;
  const k = two ? ease(f, SHRINK[0], SHRINK[1]) : 0;
  const scale = interpolate(k, [0, 1], [1, SMALL / BIG]);
  const colW = safe.width / 2 - 12;
  const y0 = safe.top + 210;
  return (
    <Paper>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top }}>
        <Rise text="The numbers" at={2} size={130} />
        <Type text="every one of them counted from the sessions" at={14} cps={2.6} style={{ fontSize: 24, marginTop: 8 }} />
      </div>
      {nums.slice(0, 4).map((n, i) => (
        <div key={i} style={{ position: 'absolute', left: safe.left, top: y0 + i * ROW, transform: `scale(${scale})`, transformOrigin: 'top left', width: interpolate(k, [0, 1], [safe.width, colW / (SMALL / BIG)]) }}>
          <Stat n={n} at={16 + i * 22} size={BIG} quipWidth={interpolate(k, [0, 1], [safe.width, colW / (SMALL / BIG)])} quipSize={24} />
        </div>
      ))}
      {two && nums.slice(4).map((n, j) => (
        <div key={j} style={{ position: 'absolute', left: safe.left + colW + 24, top: y0 + j * ROW, width: colW, opacity: ease(f, 148 + j * 14, 156 + j * 14) }}>
          <Stat n={n} at={150 + j * 14} size={SMALL} quipWidth={colW} quipSize={18} />
        </div>
      ))}
      <div style={{ position: 'absolute', left: safe.left, right: safe.right, top: y0 - 22, height: 2, background: 'rgba(23,19,17,.2)', transformOrigin: 'left', transform: `scaleX(${ease(f, 8, 30)})` }} />
    </Paper>
  );
};
