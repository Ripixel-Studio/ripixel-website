// Scene 5, the shape of the year. The weekly-hours line draws itself left to right over
// beats 1–7 with its area fading in behind; each high pins as the line passes it, with its
// stamp on a magenta label; the biggest week types in last.
import React from 'react';
import { useCurrentFrame, interpolate, Easing } from 'remotion';
import { Paper, Rise, Type, Kicker, useSafe, ease, pop, INK, MAG, PAPER, YEL, M, D } from '../motion.jsx';
import { labelRows } from '../layout.mjs';

const LABEL_W = 260, ROW_H = 100;

const DRAW = [15, 105];
const CHART_H = 520;

export const Arc = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const w = card?.w || 1000, h = card?.h || 260;
  const sx = safe.width / w, sy = CHART_H / h;
  const t = interpolate(f, DRAW, [0, 1], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const top = safe.top + 430;
  const highs = card?.highs || [];
  const rows = labelRows(highs.map((hi) => hi.x * sx), safe.width, LABEL_W);
  return (
    <Paper blot={YEL}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="The shape of the year" at={2} size={100} />
        <Type text="hours a week, January to December" at={14} cps={2.6} style={{ fontSize: 24, marginTop: 10 }} />
      </div>
      <svg width={safe.width} height={CHART_H} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ position: 'absolute', left: safe.left, top, overflow: 'visible' }}>
        <defs><clipPath id="arc-drawn"><rect x={-10} y={-h} width={t * (w + 10) + (t > 0 ? 10 : 0)} height={h * 3} /></clipPath></defs>
        {card?.area && <path d={card.area} clipPath="url(#arc-drawn)" fill={YEL} opacity={0.55 * ease(f, DRAW[0], DRAW[0] + 30)} />}
        {card?.line && <path d={card.line} clipPath="url(#arc-drawn)" fill="none" stroke={INK} strokeWidth={6} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      {highs.map((hi, i) => {
        const passed = t * w >= hi.x;
        const at = interpolate(hi.x / w, [0, 1], DRAW);
        const p = passed ? pop(f, at, { damping: 10, stiffness: 170 }) : 0;
        const x = safe.left + hi.x * sx, y = top + hi.y * sy;
        const row = rows[i];
        const lane = top - 96 - Math.max(0, row) * ROW_H; // row 0 nearest the chart
        const labelLeft = safe.left + Math.min(hi.x * sx, safe.width - LABEL_W);
        return (
          <React.Fragment key={i}>
            {row >= 0 && <div style={{ position: 'absolute', left: x - 1.5, top: lane + 30, zIndex: 1, width: 3, height: Math.max(0, y - lane - 30), background: INK, transformOrigin: 'bottom', transform: `scaleY(${p})` }} />}
            <div style={{ position: 'absolute', left: x - 12, top: y - 12, width: 24, height: 24, borderRadius: 12, background: MAG, border: `3px solid ${INK}`, transform: `scale(${p})` }} />
            {row >= 0 && <div style={{ position: 'absolute', left: labelLeft, top: lane, zIndex: 2, width: LABEL_W - 12, background: PAPER, paddingLeft: 6, transform: `translateY(${(1 - p) * 30}px)`, opacity: Math.min(1, p * 2) }}>
              <span style={{ background: MAG, color: PAPER, fontFamily: M, fontWeight: 700, fontSize: 20, letterSpacing: 2, padding: '4px 10px', display: 'inline-block', transform: 'rotate(-3deg)' }}>{hi.stamp}</span>
              <div style={{ fontFamily: M, fontSize: 18, fontWeight: 700, marginTop: 8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{hi.title}</div>
              <div style={{ fontFamily: M, fontSize: 18 }}>{hi.date}</div>
            </div>}
          </React.Fragment>
        );
      })}
      <div style={{ position: 'absolute', left: safe.left, top: top + CHART_H + 14, width: safe.width, height: 30, borderTop: `3px solid ${INK}`, transformOrigin: 'left', transform: `scaleX(${ease(f, 6, 30)})` }}>
        {(card?.months || []).map((m) => (
          <span key={m.label} style={{ position: 'absolute', left: `${m.x}%`, top: 8, fontFamily: M, fontSize: 18, fontWeight: 700 }}>{m.label.toUpperCase()}</span>
        ))}
      </div>
      {card?.peak && (
        <div style={{ position: 'absolute', left: safe.left, top: top + CHART_H + 80, display: 'flex', alignItems: 'baseline', gap: 18 }}>
          <Type text="BIGGEST WEEK" at={DRAW[1] + 6} cps={2} style={{ fontSize: 26, fontWeight: 700 }} />
          <div style={{ fontFamily: D, fontSize: 84, lineHeight: 1, opacity: ease(f, DRAW[1] + 14, DRAW[1] + 24), transform: `translateY(${(1 - ease(f, DRAW[1] + 14, DRAW[1] + 28)) * 30}px)` }}>{card.peak}</div>
        </div>
      )}
    </Paper>
  );
};
