// Scene 1, the cover. Frame 0 is already a cover (paper, two polaroids at rest, the year in
// its inks) because it is the Reel's thumbnail; then the rest of the polaroids drop in, the
// title rises, the inks slide into register, the sessions sticker pops, the strap types.
import React from 'react';
import { Img, useCurrentFrame } from 'remotion';
import { Paper, Rise, Type, Kicker, YearInk, useSafe, pop, ease, INK, YEL, MAG, D, M } from '../motion.jsx';
import { coverLayout } from '../layout.mjs';

const SPOTS = [[0, 10, -7], [300, 0, 5], [600, 30, -3], [130, 300, 6], [450, 290, -5]];

const Polaroid = ({ photo, x, y, r, at, settled }) => {
  const f = useCurrentFrame();
  const s = settled ? 1 : pop(f, at, { damping: 13, stiffness: 120, mass: 0.9 });
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: 250, padding: '12px 12px 46px', background: '#fff', boxShadow: '0 16px 36px rgba(23,19,17,.28)', transform: `translateY(${(1 - s) * -900}px) rotate(${r + (1 - s) * 30}deg)`, opacity: Math.min(1, s * 3) }}>
      <Img src={photo.url} style={{ width: 226, height: 250, objectFit: 'cover', display: 'block' }} />
      <div style={{ fontFamily: M, fontSize: 15, marginTop: 8, color: INK, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{photo.title}</div>
    </div>
  );
};

export const Cover = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const photos = (card?.photos || []).filter((p) => p && p.url).slice(0, 5);
  const k = safe.width / 940;
  const { titleTop, stickerTop, settled } = coverLayout(safe, photos.length > 0);
  const at = (/** @type {number} */ n) => (settled ? n - 120 : n); // no photos: frame 0 is the settled cover
  const sticker = card?.sticker;
  const sp = pop(f, at(38), { damping: 8, stiffness: 160 });
  return (
    <Paper blot={MAG}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top }}>
        {photos.map((p, i) => <Polaroid key={i} photo={p} x={SPOTS[i][0] * k} y={SPOTS[i][1]} r={SPOTS[i][2]} at={4 + (i - 2) * 6} settled={i < 2} />)}
      </div>
      {sticker && (
        <div style={{ position: 'absolute', left: safe.left + safe.width - 210, top: stickerTop, width: 200, height: 200, borderRadius: 100, background: YEL, border: `4px solid ${INK}`, display: 'grid', placeItems: 'center', textAlign: 'center', transform: `rotate(${-12 + (1 - sp) * 40}deg) scale(${sp})` }}>
          <div><div style={{ fontFamily: D, fontSize: 68, lineHeight: 1 }}>{sticker.value}</div><div style={{ fontFamily: M, fontSize: 18, fontWeight: 700, letterSpacing: 1 }}>{String(sticker.label).toUpperCase()}</div></div>
        </div>
      )}
      <div style={{ position: 'absolute', left: safe.left, top: titleTop, width: safe.width }}>
        <Type text="JAMES KING · THE FITNESS ZINE · THE ANNUAL ISSUE" at={at(6)} cps={2.4} style={{ fontSize: 22 }} />
        <Rise text="The year in sweat" at={at(10)} size={104} style={{ marginTop: 6 }} />
      </div>
      <div style={{ position: 'absolute', left: safe.left - 6, top: titleTop + 150 }}>
        <YearInk text={String(deck.year)} size={270} at={-8} settled={settled} />
      </div>
      <div style={{ position: 'absolute', left: safe.left, top: titleTop + 440, width: safe.width, opacity: ease(f, at(60), at(70)) }}>
        {(card?.strap || []).slice(0, 3).map((line, i) => <Type key={i} text={line} at={at(62 + i * 14)} cps={2.6} style={{ fontSize: 24, fontWeight: 700 }} />)}
      </div>
    </Paper>
  );
};
