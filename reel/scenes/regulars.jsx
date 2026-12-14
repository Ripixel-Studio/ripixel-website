// The regulars (the page's chapter 06): the things that kept coming back, one row each.
// parkrun: every run of the year drops in as a dot in date order (higher is faster) and
// the best one rings yellow; the club: its weeks fill left to right; the streak: the
// month's days tick off one by one while the count stamps; the repeat races slide in.
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { Paper, Rise, Kicker, InkNumber, Type, useSafe, ease, pop, INK, MAG, YEL, BLU, PAPER, D, M } from '../motion.jsx';

const Head = ({ n, name, at, ink = MAG }) => {
  const f = useCurrentFrame();
  const s = ease(f, at, at + 14);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, opacity: s, transform: `translateX(${(1 - s) * -80}px)` }}>
      <span style={{ background: ink, color: PAPER, fontFamily: D, fontSize: 40, lineHeight: 1, padding: '6px 12px 2px' }}>×{n}</span>
      <span style={{ fontFamily: D, fontSize: 48, lineHeight: 1, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
    </div>
  );
};

export const Regulars = ({ card, deck }) => {
  const f = useCurrentFrame();
  const safe = useSafe();
  const pk = card?.parkrun, club = card?.club, st = card?.streak, races = card?.races || [];
  const rows = [pk && 'pk', club && 'club', st && 'st', races.length && 'races'].filter(Boolean);
  // each row's start, so a missing row does not leave a hole in the timing
  const at = Object.fromEntries(rows.map((r, i) => [r, 16 + i * 46]));
  const W = safe.width;
  return (
    <Paper blot={BLU}>
      <Kicker year={deck.year} n={card.n} outOf={card.outOf} />
      <div style={{ position: 'absolute', left: safe.left, top: safe.top, width: W, display: 'flex', flexDirection: 'column', gap: 34 }}>
        <div>
          <Rise text="The regulars" at={2} size={116} />
          <Type text="THE THINGS THAT KEPT COMING BACK" at={10} cps={3} style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }} />
        </div>

        {pk && (
          <div>
            <Head n={pk.count} name="parkrun" at={at.pk} ink={MAG} />
            <div style={{ position: 'relative', height: 300, marginTop: 14, borderLeft: `3px solid ${INK}`, borderBottom: `3px solid ${INK}` }}>
              {pk.dots.map((d, i) => {
                const p = pop(f, at.pk + 8 + i * 1.6, { damping: 11, stiffness: 200 });
                const r = d.best ? 30 : 15;
                const ring = d.best ? ease(f, at.pk + 8 + i * 1.6 + 6, at.pk + 8 + i * 1.6 + 30) : 0;
                return (
                  <React.Fragment key={i}>
                    {d.best && ring > 0 && ring < 1 && <div style={{ position: 'absolute', left: `calc(${d.left}% - ${r + ring * 50}px)`, bottom: `calc(${d.bottom * 0.86}% - ${r + ring * 50}px)`, width: (r + ring * 50) * 2, height: (r + ring * 50) * 2, borderRadius: '50%', border: `${6 * (1 - ring) + 1}px solid ${BLU}`, opacity: 1 - ring }} />}
                    <div style={{ position: 'absolute', left: `calc(${d.left}% - ${r / 2}px)`, bottom: `calc(${d.bottom * 0.86}% - ${r / 2}px)`, width: r, height: r, borderRadius: '50%',
                      background: d.best ? YEL : d.off ? 'transparent' : d.pb ? BLU : INK, border: d.best || d.off ? `3px solid ${INK}` : 'none', boxSizing: 'border-box',
                      transform: `translateY(${(1 - p) * -120}px) scale(${p})`, opacity: Math.min(1, p * 3) }} />
                  </React.Fragment>
                );
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontFamily: M, fontSize: 21, fontWeight: 700, opacity: ease(f, at.pk + 40, at.pk + 50) }}>
              <span><span style={{ background: YEL, padding: '0 6px' }}>BEST {pk.best}</span> {pk.bestWhen.toUpperCase()}</span>
              <span>AVG {pk.avg} · {pk.courses} COURSES</span>
            </div>
          </div>
        )}

        {club && (
          <div>
            <Head n={club.count} name={club.name} at={at.club} ink={BLU} />
            <div style={{ display: 'flex', gap: 3, marginTop: 14, height: 52 }}>
              {club.weeks.map((on, i) => {
                const s = ease(f, at.club + 8 + i * 0.7, at.club + 14 + i * 0.7);
                return <div key={i} style={{ flex: 1, background: on ? BLU : 'transparent', border: `2px solid ${on ? INK : 'rgba(23,19,17,.22)'}`, transform: `scaleY(${on ? s : 1})`, transformOrigin: 'bottom', opacity: on ? 1 : s }} />;
              })}
            </div>
            <div style={{ display: 'flex', gap: 26, marginTop: 10, fontFamily: M, fontSize: 20 }}>
              {club.stats.map((x, i) => <span key={i} style={{ opacity: ease(f, at.club + 30 + i * 4, at.club + 38 + i * 4) }}>{x.label.toUpperCase()} <b>{x.value}</b></span>)}
            </div>
          </div>
        )}

        {st && (
          <div style={{ display: 'flex', gap: 30, alignItems: 'flex-start' }}>
            <div style={{ flex: 'none' }}>
              <div style={{ fontFamily: M, fontWeight: 700, fontSize: 18, marginBottom: 6, opacity: ease(f, at.st, at.st + 8) }}>{st.month.toUpperCase()}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 38px)', gap: 5 }}>
                {Array.from({ length: st.lead }, (_, i) => <div key={`l${i}`} />)}
                {st.cells.map((c, i) => {
                  const p = pop(f, at.st + 6 + i * 1.3, { damping: 10, stiffness: 220 });
                  return <div key={i} style={{ height: 38, display: 'grid', placeItems: 'center', fontFamily: M, fontSize: 14, fontWeight: 700, background: c.done ? MAG : 'transparent', color: c.done ? PAPER : INK, border: `2px solid ${INK}`, boxSizing: 'border-box', transform: `scale(${c.done ? 0.3 + 0.7 * p : 1})`, opacity: c.done ? Math.min(1, p * 2) : ease(f, at.st, at.st + 8) }}>{c.d}</div>;
                })}
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: D, fontSize: 48, lineHeight: 1, textTransform: 'uppercase', opacity: ease(f, at.st, at.st + 12) }}>{st.name}</div>
              <div style={{ marginTop: 8 }}><InkNumber display={st.label} at={at.st + 8} dur={36} size={120} /></div>
              <Type text={st.blurb} at={at.st + 40} cps={3} style={{ fontSize: 21, marginTop: 6 }} />
            </div>
          </div>
        )}

        {races.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            {races.map((r, i) => {
              const s = pop(f, at.races + i * 6, { damping: 11, stiffness: 150 });
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: PAPER, border: `3px solid ${INK}`, boxShadow: `5px 5px 0 ${i % 2 ? YEL : MAG}`, padding: '8px 14px', transform: `translateX(${(1 - s) * 1400}px) rotate(${i % 2 ? 1 : -1}deg)`, opacity: f >= at.races + i * 6 ? 1 : 0 }}>
                  <span style={{ fontFamily: D, fontSize: 34, lineHeight: 1, textTransform: 'uppercase' }}>{r.name}</span>
                  <span style={{ fontFamily: D, fontSize: 34, lineHeight: 1, color: MAG }}>×{r.count}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Paper>
  );
};
