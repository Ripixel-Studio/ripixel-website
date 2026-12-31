// The people carousel for the Instagram grid (1080×1440, 3:4): a top post with somebody from
// every group, then a slide per group. The photos are the point, big enough to tag: the type
// stays off them. Three layouts, so a swipe does not show the same page six times.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { INK, PAPER, D, M } from '../motion.jsx';
import { Photo, Dots } from './kit.jsx';
import { fitSize } from './layout.mjs';

const W = 1080, H = 1440;

const Top = ({ s }) => {
  const c = 352, h = 344;
  const title = `My people of ${s.year}`;
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      <Dots ink="#F2C13C" at="50% 100%" size={70} opacity={0.6} />
      {s.photos.slice(0, 9).map((p, i) => <div key={i} style={{ position: 'absolute', left: 6 + (i % 3) * (c + 6), top: 6 + Math.floor(i / 3) * (h + 6) }}><Photo p={p} w={c} h={h} fill={0.88} max={2.4} /></div>)}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1050, height: 14, background: '#D32E84' }} />
      <div style={{ position: 'absolute', left: 48, top: 1076, fontFamily: D, fontSize: fitSize(title, 984, 150), lineHeight: 1.2, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
        <span style={{ position: 'absolute', left: 9, top: 5, color: '#D32E84' }}>{title}</span>
        <span style={{ position: 'relative', color: INK }}>{title}</span>
      </div>
      {s.line ? <div style={{ position: 'absolute', left: 52, top: 1262, width: 970, fontFamily: M, fontWeight: 700, fontSize: 31 }}>{s.line}</div> : null}
      <div style={{ position: 'absolute', left: 48, top: 1322, width: 990, display: 'flex', flexWrap: 'wrap', gap: 9 }}>
        {s.groups.map((g) => <span key={g.name} style={{ background: g.a, color: '#fff', fontFamily: D, fontSize: 27, lineHeight: 1.1, padding: '7px 12px 3px', textTransform: 'uppercase' }}>{g.name} ×{g.count}</span>)}
      </div>
    </AbsoluteFill>
  );
};

/** x, y, w, h of each photo; the first is the biggest. */
const LAYOUTS = [
  [[0, 0, 1080, 640], [0, 648, 536, 520], [544, 648, 536, 520]],
  [[0, 0, 1080, 700], [0, 708, 355, 460], [363, 708, 354, 460], [725, 708, 355, 460]],
  [[0, 0, 712, 700], [720, 0, 360, 346], [720, 354, 360, 346], [0, 708, 536, 460], [544, 708, 536, 460]],
];

const Group = ({ s }) => {
  const enough = LAYOUTS.filter((l) => l.length <= s.photos.length);
  const boxes = (enough.length ? enough : [[[0, 0, 1080, 1168]]])[(s.n || 0) % Math.max(1, enough.length)];
  const bg = s.dark ? '#120D1C' : PAPER, fg = s.dark ? PAPER : INK;
  // a long name takes two lines rather than going small
  const two = s.name.length > 18;
  const size = two ? fitSize(s.name, 760, 104, 2) : fitSize(s.name, 760, 150);
  return (
    <AbsoluteFill style={{ background: bg }}>
      <Dots ink={s.a} at="100% 100%" size={42} opacity={0.45} />
      {boxes.map(([x, y, w, h], i) => <div key={i} style={{ position: 'absolute', left: x, top: y }}><Photo p={s.photos[i]} w={w} h={h} fill={0.9} max={1.9} /></div>)}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1168, height: 16, background: s.b }} />
      <div style={{ position: 'absolute', left: 48, top: 1184, height: 256, width: 780, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ position: 'relative', fontFamily: D, fontSize: size, lineHeight: 1.12, textTransform: 'uppercase', whiteSpace: two ? 'normal' : 'nowrap' }}>
          <span style={{ position: 'absolute', left: 7, top: 4, color: s.a }}>{s.name}</span><span style={{ position: 'relative', color: fg }}>{s.name}</span>
        </div>
      </div>
      <div style={{ position: 'absolute', right: 40, top: 1206, width: 196, height: 196, borderRadius: '50%', background: s.b, color: s.b === '#2148C0' ? '#fff' : INK, border: `5px solid ${s.dark ? PAPER : INK}`, boxSizing: 'border-box', display: 'grid', placeItems: 'center', textAlign: 'center', transform: 'rotate(-9deg)' }}>
        <div><div style={{ fontFamily: D, fontSize: 80, lineHeight: 1 }}>{s.count}</div><div style={{ fontFamily: M, fontWeight: 700, fontSize: 20, textTransform: 'uppercase' }}>{s.unit}</div></div>
      </div>
    </AbsoluteFill>
  );
};

export const PeoplePost = ({ slide }) => (!slide ? null : slide.id === 'top' ? <Top s={slide} /> : <Group s={slide} />);
export const POST = { width: W, height: H };
