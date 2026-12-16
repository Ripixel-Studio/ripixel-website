// Hyrox (the page's chapter 06, the regulars). Every race replayed at once on one clock:
// the lanes build run by run and station by station as a race clock ticks up, each finish
// time stamps as its lane ends, the fastest in each division (solo, doubles) takes a sticker; then the best at each
// station pops in, two rows of four.
import React from 'react';
import { useCurrentFrame, interpolate } from 'remotion';
import { Paper, Rise, Type, Kicker, InkNumber, useSafe, ease, pop, INK, MAG, YEL, PAPER, BLU, D, M } from '../motion.jsx';

const GO = 34, RUN = 96;           // the race clock: frames from the gun to the slowest finish
const secsOf = (t) => String(t || '').split(':').reduce((a, v) => a * 60 + (Number(v) || 0), 0);
const hms = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60); return `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };

export const Hyrox = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const lanes = (card?.lanes || []).slice(0, 6);
  const maxW = Math.max(1, ...lanes.map((l) => l.width));
  // the clock runs in % of the track; seconds per % from any lane with a time
  const ref = lanes.find((l) => secsOf(l.time) && l.width) || { width: 1, time: '0' };
  const spp = secsOf(ref.time) / ref.width;
  const pct = interpolate(f, [GO, GO + RUN], [0, maxW], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const LANE = Math.min(132, Math.floor(560 / Math.max(1, lanes.length)));
  const track = safe.width - 10;
  const top = safe.top + 250;
  const stationsAt = GO + RUN + 14;
  return (
    <Paper blot={YEL}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Rise text="Hyrox" at={2} size={130} />
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
            <span style={{ fontFamily: D, fontSize: 70, lineHeight: 1, marginBottom: 14 }}>×</span>
            <InkNumber display={String(card?.count || lanes.length)} at={8} dur={20} size={130} />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
          <Type text="EVERY RACE, ONE CLOCK" at={14} cps={2.4} style={{ fontSize: 24, fontWeight: 700 }} />
          <div style={{ fontFamily: M, fontWeight: 700, fontSize: 40, background: INK, color: YEL, padding: '4px 14px', opacity: ease(f, GO - 8, GO), fontVariantNumeric: 'tabular-nums' }}>{hms(pct * spp)}</div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: safe.left, top, width: safe.width }}>
        {lanes.map((l, i) => {
          const done = pct >= l.width;
          const finAt = GO + (l.width / maxW) * RUN;
          const st = pop(f, finAt, { damping: 9, stiffness: 190 });
          const fst = l.fastest ? pop(f, finAt + 6, { damping: 8, stiffness: 160 }) : 0;
          const scale = track * 0.86 / maxW;          // leave room for the time at the end
          return (
            <div key={i} style={{ position: 'relative', height: LANE, opacity: ease(f, 10 + i * 3, 18 + i * 3) }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, whiteSpace: 'nowrap' }}>
                <span style={{ fontFamily: D, fontSize: 40, textTransform: 'uppercase', lineHeight: 1.05 }}>{l.title}</span>
                <span style={{ fontFamily: M, fontSize: 19, opacity: 0.7 }}>{l.date.toUpperCase()} · {l.sub}</span>
              </div>
              <div style={{ position: 'relative', height: 42, marginTop: 8, borderBottom: `2px dashed rgba(23,19,17,.25)` }}>
                {l.segs.map((g, k) => {
                  const w = Math.max(0, Math.min(g.w, pct - g.left));
                  if (w <= 0) return null;
                  return <div key={k} style={{ position: 'absolute', left: g.left * scale, width: w * scale, top: g.isRun ? 4 : 0, height: g.isRun ? 34 : 42, background: g.isRun ? INK : (l.fastest ? MAG : YEL), border: g.isRun ? 'none' : `2px solid ${INK}`, boxSizing: 'border-box' }} />;
                })}
                {done && (
                  <div style={{ position: 'absolute', left: l.width * scale + 12, top: -4, fontFamily: D, fontSize: 44, lineHeight: 1, transform: `scale(${0.4 + 0.6 * st})`, transformOrigin: 'left center', color: l.fastest ? MAG : INK }}>{l.time}</div>
                )}
                {l.fastest && fst > 0.01 && (
                  <div style={{ position: 'absolute', right: -6, top: -58, background: YEL, border: `3px solid ${INK}`, fontFamily: D, fontSize: 26, padding: '2px 12px', boxShadow: `4px 4px 0 ${MAG}`, transform: `rotate(${8 - (1 - fst) * 40}deg) scale(${fst})` }}>{l.fastest}</div>
                )}
              </div>
            </div>
          );
        })}
        <div style={{ display: 'flex', gap: 22, marginTop: 4, fontFamily: M, fontSize: 18, fontWeight: 700, opacity: ease(f, GO, GO + 10) }}>
          <span><i style={{ display: 'inline-block', width: 26, height: 12, background: INK, marginRight: 8 }} />RUN</span>
          <span><i style={{ display: 'inline-block', width: 26, height: 14, background: YEL, border: `2px solid ${INK}`, marginRight: 8 }} />STATION</span>
        </div>
      </div>
      {(card?.stations || []).length > 0 && (
        <div style={{ position: 'absolute', left: safe.left, width: safe.width, top: top + lanes.length * LANE + 64 }}>
          <Type text="BEST AT EACH STATION" at={stationsAt} cps={3} style={{ fontSize: 22, fontWeight: 700, color: BLU, marginBottom: 12 }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
            {card.stations.map((x, i) => {
              const p = pop(f, stationsAt + 4 + i * 3, { damping: 10, stiffness: 170 });
              return (
                <div key={i} style={{ background: PAPER, border: `3px solid ${INK}`, boxShadow: `4px 4px 0 ${i % 2 ? MAG : BLU}`, padding: '8px 10px', transform: `scale(${p}) rotate(${(1 - p) * (i % 2 ? 10 : -10)}deg)`, opacity: Math.min(1, p * 2) }}>
                  <div style={{ fontFamily: M, fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.label.toUpperCase()}</div>
                  <div style={{ fontFamily: D, fontSize: 44, lineHeight: 1.05 }}>{x.time}</div>
                  <div style={{ fontFamily: M, fontSize: 13, opacity: 0.65 }}>{x.where.toUpperCase()}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Paper>
  );
};
