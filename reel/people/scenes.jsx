// The people reels' scenes. Every group opens on its cover and ends on everyone; between
// them each has scenes of its own, so no two reels are the same (tasks/fitness-year-people.mjs
// GROUPS says which). `d` is the group's deck, `s` the scene, `frames` its length.
import React from 'react';
import { AbsoluteFill, Img, useCurrentFrame, interpolate, Easing } from 'remotion';
import { Paper, InkNumber, ease, pop, INK, PAPER, D, M } from '../motion.jsx';
import { S, src, Photo, Print, Title, Slab, Dots, Sticker } from './kit.jsx';
import { fitSize, jig, wallGrid } from './layout.mjs';

const clampLerp = (f, a, b, x, y, easing) => interpolate(f, [a, b], [x, y], { easing, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
/** 1 on the beat, decaying before the next. */
const beat = (f, every = 15) => Math.pow(1 - (f % every) / every, 3);

// ---- the cover: a full photo that riffles through five others and lands back ------------
export const Cover = ({ d, s }) => {
  const f = useCurrentFrame();
  // frame 0 is the Reel's thumbnail, so it is the finished cover; the riffle comes after
  const i = Math.floor((f - 22) / 6);
  const p = f >= 22 && i < s.flick.length ? s.flick[i] : s.photo;
  const back = 22 + s.flick.length * 6;
  const z = f >= back ? 1.09 - 0.07 * ease(f, back, back + 40) : f < 22 ? 1.02 + f * 0.001 : 1.05;
  const size = fitSize(d.name, S.w, 210, d.name.length > 14 ? 2 : 1);
  const kick = f >= back ? pop(f, back, { damping: 9, stiffness: 170 }) : 1;
  return (
    <AbsoluteFill style={{ background: d.dark ? '#120D1C' : PAPER }}>
      <Photo p={p} w={1080} h={1190} fill={0.86} max={2} cy={0.5} zoom={z} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1160, height: 34, background: d.b }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1178, height: 742, background: d.dark ? '#120D1C' : PAPER }}><Dots ink={d.a} at="92% 70%" size={50} opacity={0.4} /></div>
      <div style={{ position: 'absolute', left: S.left, top: 1112 }}><Slab text={`My people of ${d.year}`} bg={d.a} color="#fff" size={50} at={-40} r={-2} /></div>
      <div style={{ position: 'absolute', left: S.left, top: 1226, transform: `scale(${0.94 + 0.06 * kick})`, transformOrigin: 'left top' }}>
        <Title text={d.name} a={d.a} b={d.b} size={size} lines={2} settled color={d.dark ? PAPER : INK} />
      </div>
      <Sticker big={s.count} small={s.unit} bg={d.b} color={d.b === '#2148C0' ? '#fff' : INK} settled={f < back} at={back} style={{ right: 60, top: 930 }} />
    </AbsoluteFill>
  );
};

// ---- Dean: photobooth strips, up and down, a flash on the beat --------------------------
export const Booth = ({ d, s, frames }) => {
  const f = useCurrentFrame();
  const cols = [0, 1, 2].map((c) => s.photos.filter((_, i) => i % 3 === c));
  const W = 340, H = 400, step = H + 22;
  return (
    <AbsoluteFill style={{ background: d.a }}>
      <Dots ink={d.b} at="50% 50%" size={80} opacity={0.35} />
      {cols.map((list, c) => {
        const len = list.length * step;
        const go = clampLerp(f, 0, frames + 14, 0, 1500 + c * 130, Easing.bezier(0.3, 0.1, 0.5, 1));
        const y = ((c % 2 ? -len + go : -go) % len + len) % len;
        return (
          <div key={c} style={{ position: 'absolute', left: 14 + c * 356, top: 0, width: W, height: 1920, background: '#fff', transform: `rotate(${(c - 1) * 0.8}deg)`, boxShadow: '0 0 40px rgba(0,0,0,.35)' }}>
            {Array.from({ length: Math.ceil(1920 / step) + 2 }, (_, k) => {
              const n = Math.floor(y / step) + k;
              return <div key={n} style={{ position: 'absolute', left: 16, top: n * step - y + 11 }}><Photo p={list[((n % list.length) + list.length) % list.length]} w={W - 32} h={H} small fill={0.8} max={2.4} /></div>;
            })}
          </div>
        );
      })}
      <AbsoluteFill style={{ background: '#fff', opacity: f < 16 ? 0 : 0.5 * beat(f, 30) * (f % 30 < 9 ? 1 : 0) }} />
      <div style={{ position: 'absolute', left: S.left - 20, top: 1130 }}>
        <Slab text="Same two faces." at={14} bg={INK} size={112} r={-3} />
        <br />
        <Slab text="Every single week." at={44} bg={d.b} color={INK} size={92} r={-3} style={{ marginTop: 6 }} />
      </div>
    </AbsoluteFill>
  );
};

// ---- the club: the same spot, Sunday after Sunday, the turnout growing under it ----------
export const Flipbook = ({ d, s, frames }) => {
  const f = useCurrentFrame();
  const n = s.photos.length;
  const run = frames - 44;
  // slow, quick, slow: the first and last Sundays can be read
  const i = Math.min(n - 1, Math.floor(clampLerp(f, 12, run, 0, n - 0.01, Easing.bezier(0.35, 0.05, 0.6, 0.95))));
  const p = s.photos[i];
  const most = Math.max(1, ...s.photos.map((x) => x.n || 0));
  return (
    <Paper blot={d.a}>
      <div style={{ position: 'absolute', left: S.left, top: 205 }}><Title text="Same spot. Every Sunday." a={d.a} b={d.b} width={940} size={92} at={2} /></div>
      <div style={{ position: 'absolute', left: 0, top: 330 }}><Photo p={p} w={1080} h={740} fill={0.95} max={2.3} cy={0.5} zoom={1.01 + 0.006 * jig(i)} /></div>
      <div style={{ position: 'absolute', left: 0, top: 1060, width: 1080, height: 14, background: d.b }} />
      <div style={{ position: 'absolute', left: S.left, top: 1092, width: S.w, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ fontFamily: D, fontSize: 104, lineHeight: 1.1, textTransform: 'uppercase' }}>{p.date}</span>
        {p.n ? <span style={{ fontFamily: D, fontSize: 104, lineHeight: 1.1, color: d.a }}>{p.n}<span style={{ fontSize: 42, color: INK, marginLeft: 12, textTransform: 'uppercase' }}>runners</span></span> : null}
      </div>
      {most > 1 && (
        <div style={{ position: 'absolute', left: S.left, top: 1230, width: S.w, height: 230, display: 'flex', alignItems: 'flex-end', gap: 5, borderBottom: `5px solid ${INK}` }}>
          {s.photos.map((x, k) => <div key={k} style={{ flex: 1, height: k <= i ? `${(x.n / most) * 100}%` : 0, background: k === i ? d.a : x.n === most ? d.b : INK }} />)}
        </div>
      )}
    </Paper>
  );
};

// ---- Code: the neon sign and what it was, then the pile of selfies ------------------------
export const Neon = ({ d, s }) => {
  const f = useCurrentFrame();
  const on = (at, k) => { const t = f - at; if (t < 0) return 0.08; if (t < 14) return [1, 0.1, 0.8, 0.15, 1][Math.floor(t / 3)] ?? 1; return 0.93 + 0.07 * Math.sin((f + k * 17) / 5); };
  const tube = (c, o) => ({ color: '#fff', opacity: Math.max(0.16, o), textShadow: `0 0 6px #fff, 0 0 18px ${c}, 0 0 42px ${c}, 0 0 90px ${c}` });
  const p = s.photos[Math.floor(f / 15) % s.photos.length];
  return (
    <AbsoluteFill style={{ background: '#0E0A17' }}>
      <div style={{ position: 'absolute', inset: 0, opacity: 0.5, filter: 'grayscale(1) contrast(1.1)' }}><Photo p={p} w={1080} h={1920} fill={0.9} max={2} zoom={1.03 + 0.04 * beat(f)} /></div>
      <AbsoluteFill style={{ background: d.a, mixBlendMode: 'multiply' }} />
      <AbsoluteFill style={{ background: 'rgba(14,10,23,.55)' }} />
      <div style={{ position: 'absolute', left: S.left, top: 290, fontFamily: D, fontSize: 96, lineHeight: 1.1, textTransform: 'uppercase', ...tube(d.a, on(4, 0)) }}>{d.count} classes</div>
      <div style={{ position: 'absolute', left: S.left, top: 440 }}>
        {s.kinds.map((k, i) => (
          <div key={k.label} style={{ display: 'flex', alignItems: 'baseline', gap: 30, height: 240, fontFamily: D, textTransform: 'uppercase', ...tube(i % 2 ? d.a : d.b, on(22 + i * 22, i + 1)) }}>
            <span style={{ fontSize: 210, lineHeight: 1.1 }}>{k.count}</span><span style={{ fontSize: 118, lineHeight: 1.1 }}>{k.label}</span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const Pile = ({ d, s, frames }) => {
  const f = useCurrentFrame();
  const n = s.photos.length;
  // each lands sooner than the last
  const start = (i) => 4 + (frames - 50) * Math.pow(i / n, 0.8);
  return (
    <AbsoluteFill style={{ background: d.dark ? '#120D1C' : d.a }}>
      <Dots ink={d.b} at="50% 45%" size={75} opacity={0.4} />
      {s.photos.map((p, i) => {
        const at = start(i);
        if (f < at || start(i + 7) < f - 8) return null; // seven deep is all anyone can see
        const t = pop(f, at, { damping: 15, stiffness: 190 });
        const wide = p.w > p.h;
        const w = wide ? 900 : 760;
        return <div key={i} style={{ position: 'absolute', left: 540 - w / 2 + jig(i) * 62, top: (wide ? 520 : 330) + jig(i, 1) * 70, transform: `scale(${1.55 - 0.55 * t}) rotate(${jig(i, 2) * 8}deg)`, opacity: Math.min(1, t * 3) }}><Print p={p} w={w} h={wide ? 640 : 880} pad={20} foot={34} small={false} fill={0.9} max={1.6} /></div>;
      })}
      <div style={{ position: 'absolute', left: S.left - 24, top: 1310 }}><Slab text="All of you lot" bg={d.b} color={INK} size={118} at={10} r={-3} /></div>
    </AbsoluteFill>
  );
};

// ---- parkrun: two lines through the finish, a token on every one ---------------------------
const Bars = ({ w, h, k }) => (
  <div style={{ display: 'flex', width: w, height: h, gap: 3 }}>{Array.from({ length: 22 }, (_, i) => <div key={i} style={{ flex: 1 + Math.abs(jig(i, k)) * 2.6, background: INK }} />)}</div>
);
export const Conveyor = ({ d, s, frames }) => {
  const f = useCurrentFrame();
  const rows = [s.photos.filter((_, i) => i % 2 === 0), s.photos.filter((_, i) => i % 2 === 1)];
  const W = 560, step = W + 30;
  return (
    <AbsoluteFill style={{ background: d.a }}>
      <Dots ink={d.b} at="50% 50%" size={90} opacity={0.22} />
      <div style={{ position: 'absolute', left: S.left, top: 150 }}><Title text="Saturday, 9am." a={d.b} b={INK} color="#fff" width={940} size={136} at={2} /></div>
      {rows.map((list, r) => {
        const go = clampLerp(f, 0, frames + 14, 0, (list.length - 1.7) * step, Easing.bezier(0.25, 0.2, 0.7, 0.9));
        return list.map((p, i) => {
          const x = r ? 1080 - W - 60 - i * step + go : 60 + i * step - go;
          if (x < -W - 60 || x > 1140) return null;
          return (
            <div key={`${r}${i}`} style={{ position: 'absolute', left: x, top: 330 + r * 640, width: W, background: '#fff', padding: 14, boxSizing: 'border-box', boxShadow: '0 16px 34px rgba(0,0,0,.35)', transform: `rotate(${jig(i, r) * 1.6}deg)` }}>
              <Photo p={p} w={W - 28} h={470} small={false} fill={0.85} max={1.9} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
                <span style={{ fontFamily: D, fontSize: 42, lineHeight: 1.1, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', maxWidth: 330 }}>{String(p.title).replace(/\s*parkrun.*$/i, '').replace(/^NYD$/i, 'Newark')}<span style={{ fontFamily: M, fontWeight: 700, fontSize: 22, marginLeft: 12, textTransform: 'none' }}>{p.date}</span></span>
                <Bars w={150} h={44} k={i + r * 9} />
              </div>
            </div>
          );
        });
      })}
    </AbsoluteFill>
  );
};

// ---- pilates: photos dropped on springs, three waves -----------------------------------
const Spring = ({ x, len, ink }) => {
  const turns = 13, w = 46;
  const pts = Array.from({ length: turns * 2 + 1 }, (_, i) => `${i % 2 ? w : 0},${(i / (turns * 2)) * len}`).join(' ');
  return <svg style={{ position: 'absolute', left: x - w / 2, top: 0, overflow: 'visible' }} width={w} height={Math.max(1, len)}><polyline points={pts} fill="none" stroke={ink} strokeWidth="7" strokeLinejoin="round" /></svg>;
};
export const Springs = ({ d, s, frames }) => {
  const f = useCurrentFrame();
  const waves = Math.max(1, Math.min(4, Math.floor(s.photos.length / 4)));
  const each = frames / waves;
  const w = Math.min(waves - 1, Math.floor(f / each));
  const g = f - w * each;
  const SPOT = [[285, 500, 480, 430], [800, 380, 440, 400], [270, 1060, 440, 400], [790, 990, 490, 430]];
  const hung = s.photos.slice(w * 4, w * 4 + 4).map((p, i) => {
    const [cx, y, pw, ph] = SPOT[i];
    const t = g - i * 4;
    const drop = t <= 0 ? -1500 : -1500 * Math.exp(-t / 5) * Math.cos(t / 9) + 70 * Math.exp(-t / 22) * Math.sin(t / 4.2);
    const gone = w < waves - 1 ? clampLerp(g, each - 9, each, 0, -1900, Easing.in(Easing.cubic)) : 0;
    return { p, i, cx, pw, ph, t, top: y + drop + gone };
  });
  return (
    <Paper blot={d.b}>
      <Dots ink={d.a} at="20% 90%" size={60} opacity={0.25} />
      {hung.map(({ i, cx, top }) => <Spring key={i} x={cx} len={top + 10} ink={INK} />)}
      {hung.map(({ p, i, cx, top, t, pw, ph }) => (
        <div key={i} style={{ position: 'absolute', left: cx - pw / 2, top, transform: `rotate(${jig(i, w) * 3 + 6 * Math.exp(-Math.max(0, t) / 20) * Math.sin(t / 6)}deg)`, transformOrigin: '50% 0' }}><Print p={p} w={pw} h={ph} small={false} fill={0.85} max={2} pad={14} foot={12} /></div>
      ))}
      <div style={{ position: 'absolute', left: S.left - 20, top: 210 }}><Slab text="I'm just here for" at={6} bg={INK} size={58} r={-2} /><br /><Slab text="feet in straps" at={20} bg={d.a} color="#fff" size={104} r={-2} /></div>
    </Paper>
  );
};

// ---- the races: one road down the year, everyone pinned along it --------------------------
export const Road = ({ d, s, frames }) => {
  const f = useCurrentFrame();
  const n = s.stops.length, step = 640;
  const yOf = (i) => 700 + i * step;
  const cam = clampLerp(f, 20, frames - 26, 0, (n - 1) * step - 80, Easing.bezier(0.3, 0.12, 0.62, 0.92));
  const len = yOf(n - 1) + 900;
  const xAt = (y) => 540 + 230 * Math.sin((y - 700) / step * Math.PI + Math.PI / 2);
  let path = `M ${xAt(-300)} -300`;
  for (let y = -260; y <= len; y += 40) path += ` L ${xAt(y).toFixed(1)} ${y}`;
  return (
    <Paper blot={d.b}>
      <div style={{ position: 'absolute', left: 0, top: -cam, width: 1080, height: len }}>
        <svg width={1080} height={len} style={{ position: 'absolute', overflow: 'visible' }}>
          <path d={path} stroke={INK} strokeWidth="96" fill="none" />
          <path d={path} stroke={d.b} strokeWidth="9" fill="none" strokeDasharray="46 38" />
        </svg>
        {s.stops.map((p, i) => {
          const y = yOf(i), left = i % 2 === 0;
          const seen = y - cam < 1640;
          if (y - cam < -900 || !seen) return null;
          // how far up the screen it has come: it lands as it arrives
          const t = Math.min(1, Math.max(0, (1640 - (y - cam)) / 330));
          const e = 1 - Math.pow(1 - t, 3);
          const w = 580;
          return (
            <div key={i} style={{ position: 'absolute', left: left ? 34 : 1080 - w - 34, top: y - 250, transform: `translateX(${(left ? -1 : 1) * (1 - e) * 700}px) rotate(${(left ? -2.5 : 2.5) + (1 - e) * 14}deg)` }}>
              <Print p={p} w={w} h={450} small={false} fill={0.85} max={1.9} pad={14} />
              <div style={{ position: 'absolute', left: left ? 26 : 8, top: 440, transform: 'rotate(-1.5deg)' }}>
                <div style={{ display: 'inline-block', background: d.a, color: '#fff', fontFamily: D, fontSize: fitSize(p.title, 520, 62), lineHeight: 1.1, padding: '10px 18px 4px', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{p.title}</div><br />
                <div style={{ display: 'inline-block', background: INK, color: PAPER, fontFamily: M, fontWeight: 700, fontSize: 25, padding: '7px 14px', whiteSpace: 'nowrap' }}>{p.sub}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ position: 'absolute', left: S.left - 20, top: 205, opacity: 1 - ease(f, 50, 62) }}><Slab text="Who was on the start line" at={3} bg={INK} size={76} r={-2} /></div>
    </Paper>
  );
};

// ---- shared: a shot a beat and a half, the numbers, the long look, the line, everyone --------
export const Slam = ({ d, s, frames }) => {
  const f = useCurrentFrame();
  const each = frames / s.shots.length;
  const i = Math.min(s.shots.length - 1, Math.floor(f / each));
  const g = f - i * each, p = s.shots[i];
  return (
    <AbsoluteFill style={{ background: INK }}>
      <Photo p={p} w={1080} h={1200} fill={0.94} max={2} cy={0.5} zoom={1.12 - 0.1 * ease(g, 0, 16) + g * 0.0009} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1200, height: 18, background: d.b }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1218, bottom: 0, background: d.a }}><Dots ink={d.b} at="100% 60%" size={55} opacity={0.35} /></div>
      <div style={{ position: 'absolute', left: S.left - 20, top: 1140 }}><Slab text={s.title} at={i ? -40 : 2} bg={INK} size={60} r={-2} /></div>
      <div key={i} style={{ position: 'absolute', left: S.left - 10, top: 1244 }}>
        <div style={{ fontFamily: D, fontSize: fitSize(p.big, S.w, 168), lineHeight: 1.1, color: '#fff', textTransform: 'uppercase', whiteSpace: 'nowrap', transform: `translateX(${(1 - ease(g, 0, 9)) * -240}px)`, opacity: ease(g, 0, 5) }}>{p.big}</div>
        <Slab key={p.small} text={p.small} at={i * each + 4} bg={d.b} color={INK} size={32} mono />
      </div>
    </AbsoluteFill>
  );
};

/** The call-outs: a number, and some of the people behind it beside it. */
export const Big = ({ d, s }) => {
  const f = useCurrentFrame();
  const n = s.items.length, h = Math.min(400, 1230 / n);
  const pw = Math.min(450, h * 1.35);
  return (
    <AbsoluteFill style={{ background: d.dark ? '#120D1C' : PAPER }}>
      <Dots ink={d.a} at="90% 8%" size={48} opacity={0.4} /><Dots ink={d.b} at="5% 96%" size={48} opacity={0.5} />
      {s.items.map((x, i) => {
        const at = 6 + i * 20;
        const t = ease(f, at, at + 14);
        const right = i % 2 === 0;
        const p = s.photos[i];
        const room = p ? 960 - pw - 34 : S.w;
        const size = Math.min(210, h * 0.62, fitSize(`${x.n}${x.unit ? 'x' : ''}`, room, 210));
        const drop = pop(f, at + 6, { damping: 12, stiffness: 150 });
        return (
          <div key={i} style={{ position: 'absolute', left: 0, top: 235 + i * h, width: 1080, height: h }}>
            {p ? <div style={{ position: 'absolute', left: right ? 1020 - pw : 60, top: 8, transform: `rotate(${(right ? 3 : -3) + (1 - drop) * 20}deg) scale(${0.4 + 0.6 * drop})`, opacity: Math.min(1, drop * 2) }}><Print p={p} w={pw} h={h - 50} small={false} fill={0.88} max={2} pad={12} /></div> : null}
            <div style={{ position: 'absolute', left: p && !right ? 60 + pw + 38 : 60, top: h * 0.1, width: room, opacity: Math.min(1, t * 2), transform: `translateX(${(1 - t) * (right ? -260 : 260)}px)` }}>
              <InkNumber display={x.n} unit={x.unit} at={at} dur={26} size={size} color={d.dark ? PAPER : INK} />
              <div style={{ marginTop: 6 }}><Slab text={x.label} at={at + 12} bg={right ? d.a : d.b} color={right || d.b === '#2148C0' ? '#fff' : INK} size={fitSize(x.label, room - 40, 48)} /></div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** One big group photo, close enough to see every face, from one end of the line to the other. */
export const Pan = ({ d, s, frames }) => {
  const f = useCurrentFrame();
  const p = s.photo, H = 1180;
  const [fx, fy, fw, fh] = p.f;
  // close: the row of faces about 2.3 screens long, but never blown up past use
  const k = Math.max(H / p.h, 1080 / p.w, Math.min(2300 / (fw * p.w), (H * 0.62) / (fh * p.h), 3.2));
  const w = p.w * k, h = p.h * k;
  const clampX = (x) => Math.min(0, Math.max(1080 - w, x));
  const ends = [clampX(110 - fx * w), clampX(970 - (fx + fw) * w)];
  const [from, to] = s.back ? [ends[1], ends[0]] : ends;
  const t = clampLerp(f, 4, frames - 34, 0, 1, Easing.bezier(0.45, 0, 0.4, 1));
  const top = Math.min(0, Math.max(H - h, H * 0.46 - (fy + fh / 2) * h));
  return (
    <AbsoluteFill style={{ background: d.dark ? '#120D1C' : PAPER }}>
      <div style={{ position: 'absolute', left: 0, top: 190, width: 1080, height: H, overflow: 'hidden' }}>
        <Img src={src(p.src)} style={{ position: 'absolute', maxWidth: 'none', width: w, height: h, left: from + (to - from) * t, top }} />
      </div>
      <div style={{ position: 'absolute', left: 0, top: 176, width: 1080, height: 16, background: d.b }} />
      <div style={{ position: 'absolute', left: S.left - 20, top: 1290 }}>
        <Slab text={s.title} at={8} bg={d.a} color="#fff" size={fitSize(s.title, 860, 92)} r={-2} /><br />
        <Slab text={s.sub} at={20} bg={INK} size={34} mono r={-2} />
      </div>
    </AbsoluteFill>
  );
};

export const Quote = ({ d, s }) => {
  const f = useCurrentFrame();
  const words = s.text.split(' ');
  const lines = Math.max(2, Math.min(5, Math.ceil(s.text.length / 17)));
  const size = fitSize(s.text, S.w, 128, lines);
  return (
    <AbsoluteFill style={{ background: INK }}>
      <Photo p={s.photo} w={1080} h={1040} fill={0.9} max={3} cy={0.5} zoom={1.02 + f * 0.0007} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1040, height: 16, background: d.b }} />
      <Dots ink={d.a} at="100% 100%" size={50} opacity={0.6} />
      <div style={{ position: 'absolute', left: S.left - 6, top: 962, width: 150, height: 150, borderRadius: '50%', background: d.a, border: `6px solid ${INK}`, boxSizing: 'border-box', overflow: 'hidden', transform: `scale(${pop(f, 2, { damping: 10, stiffness: 170 })})`, color: '#fff', fontFamily: D, fontSize: 190, lineHeight: 1.16, textAlign: 'center' }}>“</div>
      <div style={{ position: 'absolute', left: S.left, top: 1130, width: S.w + 30 }}>
        <div style={{ fontFamily: D, fontSize: size, lineHeight: 1.08, color: '#fff', textTransform: 'uppercase' }}>
          {words.map((w, i) => { const t = ease(f, 8 + i * 3.2, 18 + i * 3.2); return <span key={i} style={{ display: 'inline-block', marginRight: size * 0.23, opacity: t, transform: `translateY(${(1 - t) * 44}px)` }}>{w}</span>; })}
        </div>
        {s.when ? <div style={{ marginTop: 16 }}><Slab text={s.when} at={16 + words.length * 3.2} bg={d.a} color="#fff" size={28} mono /></div> : null}
      </div>
    </AbsoluteFill>
  );
};

export const Thanks = ({ d, s, frames }) => {
  const f = useCurrentFrame();
  const { cols, rows } = wallGrid(s.photos.length, 1080, 1920);
  const w = 1080 / cols, h = 1920 / rows, n = cols * rows;
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => jig(x, 5) - jig(y, 5));
  const at = new Map(order.map((cell, i) => [cell, 2 + (i / n) * 62]));
  const text = ease(f, 74, 90);
  return (
    <AbsoluteFill style={{ background: d.dark ? '#120D1C' : d.a }}>
      {Array.from({ length: n }, (_, i) => {
        const t = pop(f, at.get(i), { damping: 14, stiffness: 190 });
        return <div key={i} style={{ position: 'absolute', left: (i % cols) * w, top: Math.floor(i / cols) * h, transform: `scale(${t})`, opacity: Math.min(1, t * 2) }}><Photo p={s.photos[i % s.photos.length]} w={w + 1} h={h + 1} small fill={0.92} max={2.6} style={{ outline: `4px solid ${d.dark ? '#120D1C' : PAPER}`, outlineOffset: -2 }} /></div>;
      })}
      <AbsoluteFill style={{ background: d.dark ? '#120D1C' : INK, opacity: 0.12 * text }} />
      <div style={{ position: 'absolute', left: 44, top: 1010, width: 940, transform: `rotate(-3deg) scale(${0.8 + 0.2 * pop(f, 76, { damping: 10, stiffness: 160 })})`, opacity: text, background: PAPER, border: `8px solid ${INK}`, boxShadow: `18px 18px 0 ${d.b}`, padding: '40px 46px 34px', boxSizing: 'border-box' }}>
        <Title text="Thank you" a={d.a} b={d.b} width={850} size={206} at={76} />
        <div style={{ marginTop: 22 }}><Slab text={s.line} at={96} bg={d.a} color="#fff" size={fitSize(s.line, 780, 72)} /></div>
      </div>
    </AbsoluteFill>
  );
};

export const PEOPLE_SCENES = { cover: Cover, booth: Booth, flipbook: Flipbook, neon: Neon, pile: Pile, conveyor: Conveyor, springs: Springs, road: Road, slam: Slam, big: Big, pan: Pan, quote: Quote, thanks: Thanks };
