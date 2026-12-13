import React from 'react';
import {
  registerRoot, Composition, AbsoluteFill, Sequence, Img, staticFile,
  useCurrentFrame, useVideoConfig, interpolate, spring, Easing, delayRender, continueRender,
} from 'remotion';
import data from './data.json';

// ---- fonts ------------------------------------------------------------------------
const fontHandle = delayRender('fonts');
Promise.all([
  new FontFace('Anton', `url(${staticFile('anton-latin-400-normal.ttf')})`).load(),
  new FontFace('JBM', `url(${staticFile('jetbrains-mono-latin-400-normal.ttf')})`, { weight: '400' }).load(),
  new FontFace('JBM', `url(${staticFile('jetbrains-mono-latin-700-normal.ttf')})`, { weight: '700' }).load(),
]).then((fs) => { fs.forEach((f) => document.fonts.add(f)); continueRender(fontHandle); });

// ---- the zine palette ---------------------------------------------------------------
const PAPER = '#F5EFDF', INK = '#171311', YEL = '#F2C13C', MAG = '#D32E84', BLU = '#2148C0';
const TAG = { run: '#C42A72', ride: '#18A9C4', spin: '#2E5BBA', hybrid: '#F2C13C', class: '#00838A', strength: '#F25B1C', pilates: '#7C3AED', yoga: '#B79CF0', walk: '#5E8C31', other: '#6B6259' };
const D = 'Anton, Impact, sans-serif', M = 'JBM, monospace';
const out = Easing.bezier(0.16, 1, 0.3, 1); // expo-ish ease-out: fast, then a long settle

const ease = (f, a, b, from = 0, to = 1) => interpolate(f, [a, b], [from, to], { easing: out, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

// paper grain + halftone blot, shared background
const Paper = ({ dark, blot = YEL, children }) => (
  <AbsoluteFill style={{ background: dark ? INK : PAPER }}>
    <AbsoluteFill style={{ backgroundImage: `radial-gradient(${blot} 28%, transparent 30%)`, backgroundSize: '18px 18px', opacity: 0.22, maskImage: 'radial-gradient(circle at 85% 12%, black 0, transparent 38%)', WebkitMaskImage: 'radial-gradient(circle at 85% 12%, black 0, transparent 38%)' }} />
    {children}
  </AbsoluteFill>
);

// words rise in one at a time (the Hevy text reveal, in Anton)
const Rise = ({ text, at = 0, gap = 4, size = 120, color = INK, style }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ fontFamily: D, fontSize: size, lineHeight: 0.92, color, textTransform: 'uppercase', ...style }}>
      {text.split(' ').map((w, i) => {
        const t = ease(f, at + i * gap, at + i * gap + 14);
        return <span key={i} style={{ display: 'inline-block', marginRight: size * 0.22, opacity: t, transform: `translateY(${(1 - t) * size * 0.5}px)`, filter: `blur(${(1 - t) * 6}px)` }}>{w}</span>;
      })}
    </div>
  );
};

// mono label that types itself
const Type = ({ text, at = 0, cps = 1.6, style }) => {
  const f = useCurrentFrame();
  const n = Math.max(0, Math.floor((f - at) * cps));
  if (f < at) return null;
  return <div style={{ fontFamily: M, fontSize: 30, letterSpacing: 1, color: INK, ...style }}>{text.slice(0, n)}<span style={{ opacity: n < text.length && f % 8 < 4 ? 1 : 0 }}>▌</span></div>;
};

// a big number in two misregistered inks that slide into register as it counts
const InkNumber = ({ value, at, dur = 36, size = 300, unit = '', color = INK }) => {
  const f = useCurrentFrame();
  const t = ease(f, at, at + dur);
  const reg = interpolate(t, [0, 1], [40, 7]);
  const n = Math.round(value * t);
  const pop = spring({ frame: f - at - dur, fps: 30, config: { damping: 9, stiffness: 180 } });
  const s = 1 + 0.06 * Math.sin(pop * Math.PI);
  const txt = n.toLocaleString('en-GB');
  const layer = (c, dx, dy, op) => <div style={{ position: 'absolute', left: dx, top: dy, color: c, opacity: op, mixBlendMode: 'multiply' }}>{txt}<span style={{ fontSize: size * 0.35 }}>{unit}</span></div>;
  return (
    <div style={{ position: 'relative', fontFamily: D, fontSize: size, lineHeight: 1, height: size, transform: `scale(${s})`, transformOrigin: 'left center', opacity: ease(f, at, at + 6) }}>
      {layer(MAG, reg, reg * 0.5, 0.85)}
      {layer(BLU, -reg * 0.6, -reg * 0.3, 0.5)}
      <div style={{ position: 'relative', color }}>{txt}<span style={{ fontSize: size * 0.35 }}>{unit}</span></div>
    </div>
  );
};

// the yellow link band, fixed
const Band = () => (
  <div style={{ position: 'absolute', left: 0, right: 0, top: 1546, height: 104, background: YEL, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 70px', fontFamily: M }}>
    <div><div style={{ fontSize: 20, letterSpacing: 3 }}>READ THE WHOLE ISSUE</div><div style={{ fontSize: 32, fontWeight: 700 }}>james.ripixel.co.uk/life/roundup/year-2026</div></div>
    <div style={{ width: 60, height: 60, borderRadius: 30, background: INK, color: YEL, display: 'grid', placeItems: 'center', fontSize: 34 }}>→</div>
  </div>
);

const Kicker = ({ n }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: 'absolute', left: 70, right: 70, top: 230, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: M, opacity: ease(f, 0, 10) }}>
      <span style={{ background: INK, color: PAPER, padding: '6px 12px', fontSize: 24, letterSpacing: 3 }}>YEAR IN REVIEW · 2026</span>
      <span style={{ fontSize: 34, fontWeight: 700, color: INK }}>{n}</span>
    </div>
  );
};

// riso ink wipe between scenes: a yellow slab and a magenta slab sweep across
const Wipe = ({ at }) => {
  const f = useCurrentFrame();
  const a = interpolate(f, [at, at + 12, at + 24], [-1, 0, 1], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const b = interpolate(f, [at + 3, at + 15, at + 27], [-1, 0, 1], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (f < at || f > at + 28) return null;
  return (<>
    <AbsoluteFill style={{ background: MAG, transform: `translateX(${b * 110}%) skewX(-8deg)`, mixBlendMode: 'multiply' }} />
    <AbsoluteFill style={{ background: YEL, transform: `translateX(${a * 110}%) skewX(-8deg)` }} />
  </>);
};

// ---- scene 1: the cover --------------------------------------------------------------
const Cover = () => {
  const f = useCurrentFrame();
  const spots = [[70, 300, -8], [400, 270, 5], [720, 320, -4], [110, 690, 6], [430, 660, -3], [740, 710, 7]];
  return (
    <Paper blot={MAG}>
      {data.photos.map((p, i) => {
        const s = spring({ frame: f - 6 - i * 7, fps: 30, config: { damping: 13, stiffness: 120, mass: 0.9 } });
        const [x, y, r] = spots[i];
        const leave = ease(f, 120 + i * 2, 150 + i * 2);
        return (
          <div key={i} style={{ position: 'absolute', left: x, top: y - leave * 1400, width: 300, padding: '14px 14px 54px', background: '#fff', boxShadow: '0 18px 40px rgba(23,19,17,.28)', transform: `translateY(${(1 - s) * -900}px) rotate(${r + (1 - s) * 30}deg) scale(${0.9 + s * 0.1})`, opacity: Math.min(1, s * 3) }}>
            <Img src={staticFile(p.f)} style={{ width: 272, height: 300, objectFit: 'cover', display: 'block' }} />
            <div style={{ fontFamily: M, fontSize: 16, marginTop: 10, color: INK, whiteSpace: 'nowrap', overflow: 'hidden' }}>{p.date.slice(8)}/{p.date.slice(5, 7)} · {p.title}</div>
          </div>
        );
      })}
      <AbsoluteFill style={{ padding: '0 70px', justifyContent: 'flex-start', paddingTop: 1040 }}>
        <div style={{ background: PAPER, padding: '24px 28px 10px', alignSelf: 'flex-start', transform: `translateY(${ease(f, 120, 150) * -900}px)` }}>
          <Type text="JAMES KING · THE FITNESS ZINE · THE ANNUAL ISSUE" at={44} cps={2.2} style={{ fontSize: 24 }} />
          <Rise text="The year in sweat" at={50} size={118} />
        </div>
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: 60, top: 1235, transform: `translateY(${ease(f, 118, 150) * -1400}px)` }}>
        <YearInk at={62} />
      </div>
      <Band />
    </Paper>
  );
};

const YearInk = ({ at }) => {
  const f = useCurrentFrame();
  const s = spring({ frame: f - at, fps: 30, config: { damping: 11, stiffness: 90 } });
  const reg = interpolate(s, [0, 1], [120, 9]);
  const style = { position: 'absolute', fontFamily: D, fontSize: 280, lineHeight: 1, mixBlendMode: 'multiply' };
  return (
    <div style={{ position: 'relative', width: 900, height: 330, opacity: Math.min(1, s * 2) }}>
      <div style={{ ...style, color: BLU, left: -reg, top: reg * 0.3 }}>2026</div>
      <div style={{ ...style, color: MAG, left: reg, top: -reg * 0.3 }}>2026</div>
      <div style={{ ...style, color: YEL, left: 0, top: 0, mixBlendMode: 'normal', WebkitTextStroke: `6px ${INK}` }}>2026</div>
    </div>
  );
};

// ---- scene 2: the numbers -------------------------------------------------------------
const Numbers = () => {
  const t = data.totals;
  const stats = [
    { v: t.sessions, unit: '', label: 'SESSIONS', quip: `${(t.sessions / 49).toFixed(1)} a week, every week` },
    { v: t.hours, unit: 'h', label: 'ON THE CLOCK', quip: `${(t.hours / 24).toFixed(1)} days without stopping` },
    { v: t.km, unit: 'km', label: 'COVERED', quip: `${(t.km / 42.195).toFixed(1)} marathons, laid end to end` },
    { v: t.tonnes, unit: 't', label: 'LIFTED', quip: `${Math.round(t.tonnes / 12.65)} double-decker buses` },
  ];
  return (
    <Paper>
      <Kicker n="02 / 08" />
      <div style={{ position: 'absolute', left: 70, top: 310 }}>
        <Rise text="The numbers" at={4} size={150} />
        <Type text="every one of them counted from the sessions" at={18} cps={2.5} style={{ marginTop: 10 }} />
      </div>
      {stats.map((s, i) => {
        const at = 30 + i * 30;
        return (
          <div key={i} style={{ position: 'absolute', left: 70, top: 560 + i * 232 }}>
            <InkNumber value={s.v} unit={s.unit} at={at} dur={34} size={190} />
            <div style={{ display: 'flex', gap: 18, alignItems: 'baseline', marginTop: 4 }}>
              <Type text={s.label} at={at + 10} cps={2} style={{ fontWeight: 700, fontSize: 28 }} />
              <Type text={s.quip} at={at + 20} cps={2.5} style={{ fontSize: 24, color: '#6B6259' }} />
            </div>
          </div>
        );
      })}
      <Band />
    </Paper>
  );
};

// ---- scene 3: every single day ----------------------------------------------------------
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const EveryDay = () => {
  const f = useCurrentFrame();
  const FILL0 = 26, FILL = 130; // frames the year takes to fill
  const months = MON.map(() => []);
  data.cells.forEach((c, i) => { const d = new Date(Date.UTC(2026, 0, 1 + i)); months[d.getUTCMonth()].push({ ...c, i, lead: d.getUTCDay() }); });
  const progress = interpolate(f, [FILL0, FILL0 + FILL], [0, 365], { easing: Easing.inOut(Easing.quad), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  let moving = 0; data.cells.forEach((c, i) => { if (i < progress && c.tag) moving++; });
  const CELL = 30, G = 5;
  return (
    <Paper blot={BLU}>
      <Kicker n="04 / 08" />
      <div style={{ position: 'absolute', left: 70, top: 310 }}>
        <Rise text="Every single day" at={4} size={140} />
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginTop: 6, opacity: ease(f, 20, 30) }}>
          <span style={{ fontFamily: D, fontSize: 96, color: INK }}>{moving}</span>
          <span style={{ fontFamily: M, fontSize: 28 }}>DAYS MOVING, OUT OF 347</span>
        </div>
      </div>
      <div style={{ position: 'absolute', left: 70, top: 640, display: 'grid', gridTemplateColumns: 'repeat(4, auto)', columnGap: 34, rowGap: 30 }}>
        {months.map((days, m) => {
          const lead = (days[0].lead + 6) % 7;
          return (
            <div key={m}>
              <div style={{ fontFamily: M, fontWeight: 700, fontSize: 22, marginBottom: 8, opacity: ease(f, 10 + m * 2, 22 + m * 2) }}>{MON[m]}</div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(7, ${CELL - 8}px)`, gap: G, width: 7 * (CELL - 8 + G) }}>
                {Array.from({ length: lead }).map((_, k) => <div key={'l' + k} />)}
                {days.map((c) => {
                  const local = progress - c.i; // >0 once the sweep has reached this day
                  const s = spring({ frame: local * (FILL / 365) * 2.2, fps: 30, config: { damping: 8, stiffness: 200 } });
                  const ghost = ease(f, 8 + m * 2, 20 + m * 2);
                  const col = c.future ? 'transparent' : c.tag ? TAG[c.tag] || TAG.other : 'rgba(23,19,17,.12)';
                  return (
                    <div key={c.i} style={{ width: CELL - 8, height: CELL - 8, position: 'relative' }}>
                      <div style={{ position: 'absolute', inset: 0, border: '1.5px solid rgba(23,19,17,.18)', opacity: ghost }} />
                      {local > 0 && <div style={{ position: 'absolute', inset: 0, background: col, transform: `scale(${s})`, border: c.future ? '1.5px dashed rgba(23,19,17,.35)' : 'none' }} />}
                      {c.race && local > 0 && <div style={{ position: 'absolute', inset: -10, display: 'grid', placeItems: 'center', fontSize: 26, color: INK, transform: `scale(${spring({ frame: local * 0.8 - 2, fps: 30, config: { damping: 6, stiffness: 160 } }) * 1.0}) rotate(${(1 - s) * 90}deg)` }}>★</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ position: 'absolute', left: 70, right: 70, top: 1330, display: 'flex', flexWrap: 'wrap', gap: '10px 26px', fontFamily: M, fontSize: 22 }}>
        {data.legend.slice(0, 7).map(([tag, n], i) => (
          <span key={tag} style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: ease(f, FILL0 + FILL + i * 3, FILL0 + FILL + 10 + i * 3), transform: `translateY(${(1 - ease(f, FILL0 + FILL + i * 3, FILL0 + FILL + 12 + i * 3)) * 20}px)` }}>
            <span style={{ width: 20, height: 20, background: TAG[tag] }} />{tag.toUpperCase()} {n}
          </span>
        ))}
      </div>
      <Band />
    </Paper>
  );
};

// ---- the reel -----------------------------------------------------------------------------
const S1 = 165, S2 = 190, S3 = 225;
const Reel = () => (
  <AbsoluteFill style={{ background: PAPER }}>
    <Sequence durationInFrames={S1 + 14}><Cover /></Sequence>
    <Sequence from={S1} durationInFrames={S2 + 14}><Numbers /></Sequence>
    <Sequence from={S1 + S2} durationInFrames={S3}><EveryDay /></Sequence>
    <Wipe at={S1 - 12} />
    <Wipe at={S1 + S2 - 12} />
  </AbsoluteFill>
);

registerRoot(() => (
  <Composition id="Reel" component={Reel} durationInFrames={S1 + S2 + S3} fps={30} width={1080} height={1920} />
));
