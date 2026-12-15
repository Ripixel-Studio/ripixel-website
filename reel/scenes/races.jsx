// Scene 7, race day. The tickets slide in from the right one every 5 frames and stack with
// alternating tilts, PBs stamped magenta; on beat 8 the parkrun count stamps across them.
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { Paper, Rise, Type, Kicker, InkNumber, useSafe, ease, pop, INK, MAG, PAPER, YEL, D, M } from '../motion.jsx';

const ROW = 150, GAP = 16;

const Ticket = ({ t, i, at, width }) => {
  const f = useCurrentFrame();
  const s = ease(f, at, at + 16);
  const tilt = i % 2 ? 2 : -2;
  const stamp = pop(f, at + 14, { damping: 8, stiffness: 200 });
  return (
    <div style={{ position: 'relative', width, height: ROW, display: 'flex', background: PAPER, border: `3px solid ${INK}`, boxShadow: '0 10px 24px rgba(23,19,17,.18)', transform: `translateX(${(1 - s) * 1200}px) rotate(${tilt * s}deg)`, opacity: s ? 1 : 0 }}>
      <div style={{ width: 70, background: t.ink || YEL, borderRight: `3px dashed ${INK}`, display: 'grid', placeItems: 'center' }}>
        <div style={{ transform: 'rotate(-90deg)', fontFamily: M, fontWeight: 700, fontSize: 13, letterSpacing: 1, whiteSpace: 'nowrap', color: INK }}>{t.stamp}</div>
      </div>
      <div style={{ flex: 1, padding: '14px 22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: 0 }}>
        <div style={{ fontFamily: M, fontSize: 20, display: 'flex', justifyContent: 'space-between' }}><span>{t.date.toUpperCase()}</span></div>
        <div style={{ fontFamily: M, fontWeight: 700, fontSize: 24, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</div>
      </div>
      <div style={{ padding: '0 26px 0 0', display: 'flex', alignItems: 'center', fontFamily: D, fontSize: 64 }}>{t.value}<span style={{ fontSize: 28, marginLeft: 4 }}>{t.unit}</span></div>
      {t.pb && <div style={{ position: 'absolute', right: -18, top: -22, width: 64, height: 64, borderRadius: 32, background: MAG, color: PAPER, display: 'grid', placeItems: 'center', fontFamily: D, fontSize: 28, transform: `scale(${stamp}) rotate(${12 - (1 - stamp) * 60}deg)` }}>PB</div>}
    </div>
  );
};

export const Races = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const tickets = (card?.tickets || []).slice(0, 5);
  const top = safe.top + 330;
  const stampAt = 120; // beat 8
  const sp = pop(f, stampAt, { damping: 8, stiffness: 150 });
  const pr = card?.parkrun;
  const after = top + tickets.length * (ROW + GAP) + 10;
  return (
    <Paper blot={MAG}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: safe.width }}>
        <Rise text="Race day" at={2} size={130} />
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 22, marginTop: 8 }}>
          <InkNumber display={card?.count || ''} at={10} dur={30} size={130} />
          {/* the quip counts race-flagged parkruns; the stamp below counts them all, so only one shows */}
          <Type text={(card?.parkrun?.count > 0 || !card?.quip ? 'RACES' : `RACES · ${card.quip}`).toUpperCase()} at={20} cps={2.4} style={{ fontSize: 24, fontWeight: 700, marginBottom: 14 }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: safe.left, top, width: safe.width - 20 }}>
        {tickets.map((t, i) => <div key={i} style={{ marginBottom: GAP }}><Ticket t={t} i={i} at={30 + i * 5} width={safe.width - 20} /></div>)}
      </div>
      {pr?.count > 0 && f >= stampAt && (
        <div style={{ position: 'absolute', left: safe.left, width: safe.width, top: top + (tickets.length * (ROW + GAP)) / 2 - 90, display: 'grid', placeItems: 'center' }}>
          <div style={{ background: YEL, border: `5px solid ${INK}`, padding: '10px 34px', fontFamily: D, fontSize: 120, lineHeight: 1, color: INK, boxShadow: `10px 10px 0 ${MAG}`, transform: `rotate(${-7 + (1 - sp) * 25}deg) scale(${2.4 - 1.4 * sp})`, opacity: Math.min(1, sp * 2) }}>
            {pr.count} PARKRUNS
          </div>
        </div>
      )}
      {card?.more > 0 && (
        <div style={{ position: 'absolute', left: safe.left, top: after, width: safe.width }}>
          <Type text={`+ ${card.more} more in the issue`} at={stampAt + 18} cps={2.4} style={{ fontSize: 26, fontWeight: 700 }} />
        </div>
      )}
    </Paper>
  );
};
