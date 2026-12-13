// Scene 6, the go-to time. A 24-hour dial: each hour's tick grows in from the rim, its length
// the sessions started in that hour, one hour a frame; the favourite band sweeps round in
// yellow; then the band, the earliest start and the favourite day rise in beneath.
import React from 'react';
import { useCurrentFrame, interpolate, Easing } from 'remotion';
import { Paper, Rise, Type, Kicker, InkNumber, useSafe, ease, INK, MAG, YEL, M, D } from '../motion.jsx';

/** The year review's bands (tasks/fitness-year-review.mjs BANDS), by label: [from, to) hours. */
const BAND_HOURS = { 'Early starts': [4, 7], Mornings: [7, 12], Afternoons: [12, 17], Evenings: [17, 21], 'Late nights': [21, 28] };
const R = 260, TICK = 120;
const polar = (cx, cy, r, hour) => { const a = (hour / 24) * 2 * Math.PI - Math.PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };

export const Clock = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const hours = card?.hours || [];
  const max = Math.max(1, ...hours);
  const band = card?.band;
  const span = BAND_HOURS[band?.label];
  const size = 2 * R + 190;
  const cx = size / 2, cy = size / 2;
  const top = safe.top + 170;
  const sweep = interpolate(f, [50, 80], [0, 1], { easing: Easing.out(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  let arcPath = '';
  if (span) {
    const [x0, y0] = polar(cx, cy, R + 26, span[0]);
    const [x1, y1] = polar(cx, cy, R + 26, span[1]);
    arcPath = `M${x0},${y0} A${R + 26},${R + 26} 0 ${span[1] - span[0] > 12 ? 1 : 0} 1 ${x1},${y1}`;
  }
  const inBand = (h) => span && ((h >= span[0] && h < span[1]) || (h + 24 >= span[0] && h + 24 < span[1]));
  const textTop = top + size - 10;
  return (
    <Paper blot={MAG}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="Go-to time" at={2} size={130} />
      </div>
      <svg width={size} height={size} style={{ position: 'absolute', left: safe.left + (safe.width - size) / 2, top, overflow: 'visible' }}>
        <circle cx={cx} cy={cy} r={R} fill="none" stroke="rgba(23,19,17,.18)" strokeWidth={3} opacity={ease(f, 4, 16)} />
        {arcPath && <path d={arcPath} fill="none" stroke={YEL} strokeWidth={34} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - sweep} />}
        {hours.map((n, h) => {
          const g = ease(f, 14 + h, 30 + h);
          const len = (n / max) * TICK * g;
          const [x0, y0] = polar(cx, cy, R, h + 0.5);
          const [x1, y1] = polar(cx, cy, R - Math.max(len, n ? 6 * g : 0), h + 0.5);
          return n ? <line key={h} x1={x0} y1={y0} x2={x1} y2={y1} stroke={inBand(h) && sweep > 0.5 ? MAG : INK} strokeWidth={16} strokeLinecap="butt" /> : null;
        })}
        {[0, 6, 12, 18].map((h) => {
          const [x, y] = polar(cx, cy, R + 70, h);
          return <text key={h} x={x} y={y + 9} textAnchor="middle" style={{ fontFamily: M, fontWeight: 700, fontSize: 26, fill: INK, opacity: ease(f, 8, 20) }}>{String(h).padStart(2, '0')}</text>;
        })}
      </svg>
      {band && (
        <div style={{ position: 'absolute', left: safe.left + (safe.width - 300) / 2, top: top + cy - 58, width: 300, textAlign: 'center', opacity: ease(f, 70, 80) }}>
          <div style={{ display: 'inline-block' }}><InkNumber display={`${band.pct}%`} at={70} dur={26} size={104} /></div>
        </div>
      )}
      <div style={{ position: 'absolute', left: safe.left, top: textTop, width: safe.width }}>
        {band && <Rise text={`${band.label} · ${band.pct}% of sessions`} at={96} size={64} />}
        <div style={{ display: 'flex', gap: 40, marginTop: 24 }}>
          {card?.earliest && (
            <div style={{ flex: 1, opacity: ease(f, 116, 126) }}>
              <Type text="EARLIEST START" at={116} cps={2} style={{ fontSize: 22, fontWeight: 700 }} />
              <div style={{ fontFamily: D, fontSize: 72, lineHeight: 1.05 }}>{card.earliest.value}</div>
              <Type text={card.earliest.sub} at={124} cps={3} style={{ fontSize: 18 }} />
            </div>
          )}
          {card?.favourite && (
            <div style={{ flex: 1, opacity: ease(f, 130, 140) }}>
              <Type text="FAVOURITE DAY" at={130} cps={2} style={{ fontSize: 22, fontWeight: 700 }} />
              <div style={{ fontFamily: D, fontSize: 72, lineHeight: 1.05, textTransform: 'uppercase' }}>{card.favourite.title}</div>
              <Type text={`${card.favourite.value} sessions`} at={138} cps={3} style={{ fontSize: 18 }} />
            </div>
          )}
        </div>
      </div>
    </Paper>
  );
};
