// The overlay piece library for /life/studio (docs/superpowers/specs/2026-12-12-overlay-studio-design.md).
// Every piece is a function of one activity's (or roundup's) studio data, the JSON the build
// writes under /life/studio/data/. A piece offers itself when its gate passes and it renders
// without a gap. Plain browser JS, no bundler: exposes window.OV.
(function () {
const FONTS = [
  { id:'zine', name:'Zine', df:"'Anton'", dw:400, ds:'normal', dt:'uppercase', dl:'0', lf:"'JetBrains Mono'", lw:700, ll:'.12em', k:1 },
  { id:'sport', name:'Sport', df:"'Barlow Condensed'", dw:800, ds:'italic', dt:'uppercase', dl:'0', lf:"'Barlow Semi Condensed'", lw:600, ll:'.1em', k:1.02 },
  { id:'board', name:'Scoreboard', df:"'Big Shoulders Display'", dw:900, ds:'normal', dt:'uppercase', dl:'0', lf:"'IBM Plex Mono'", lw:600, ll:'.1em', k:1.0 },
  { id:'mag', name:'Magazine', df:"'Fraunces'", dw:900, ds:'normal', dt:'none', dl:'-0.02em', lf:"'DM Mono'", lw:500, ll:'.1em', k:.66 },
  { id:'heavy', name:'Heavy', df:"'Archivo Black'", dw:400, ds:'normal', dt:'uppercase', dl:'-0.02em', lf:"'Archivo'", lw:700, ll:'.08em', k:.6 },
  { id:'marker', name:'Marker', df:"'Permanent Marker'", dw:400, ds:'normal', dt:'none', dl:'0', lf:"'Space Mono'", lw:700, ll:'.06em', k:.66 },
  { id:'clean', name:'Clean', df:"'Inter'", dw:900, ds:'normal', dt:'none', dl:'-0.04em', lf:"'Inter'", lw:600, ll:'.06em', k:.7 },
];
const ZC = ['#9AA0A6', '#6CB6FF', '#7CE7A8', '#F2C94C', '#FF9A5A', '#FF5A5A'];
const ZN = ['Rest', 'Easy', 'Endurance', 'Tempo', 'Threshold', 'Max'];
// ---------- formatting ----------
const pad = (n) => String(n).padStart(2, '0');
const T = (s) => { const neg = s < 0; s = Math.abs(Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (neg ? '−' : '') + (h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`); };
const DT = (s) => (s < 0 ? '−' : '+') + T(Math.abs(s));
const km = (m) => (m / 1000).toFixed(m >= 10000 ? 1 : 2);
const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const N = (n) => Math.round(n).toLocaleString('en-GB');
const sz = (px) => `calc(${px}px * var(--k))`;
const paceOf = (s) => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;
const TITLE = (d) => d.title;
const W = 920;

// ---------- svg helpers ----------
function svg(w, h, body, cls = '') { return `<svg class="${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`; }
const LBL = (x, y, t, o = {}) => `<text x="${x}" y="${y}" fill="${o.fill || 'var(--dim)'}" style="font-family:${o.disp ? 'var(--df)' : 'var(--lf)'};font-weight:${o.disp ? 'var(--dw)' : 'var(--lw)'};font-style:${o.disp ? 'var(--ds)' : 'normal'}" font-size="${o.size || 26}" letter-spacing="${o.disp ? 0 : 2}" ${o.anchor ? `text-anchor="${o.anchor}"` : ''} ${o.w ? `data-fitw="${o.w}"` : ''}>${t}</text>`;
function smooth(v, k) { return v.map((x, i) => { if (x == null) return null; const win = v.slice(Math.max(0, i - k), i + k + 1).filter(y => y != null); return win.reduce((a, b) => a + b, 0) / win.length; }); }
function linePath(v, w, h, o = {}) {
  const good = v.filter(x => x != null);
  let lo = o.lo ?? Math.min(...good), hi = o.hi ?? Math.max(...good);
  if (o.pad) { const p = (hi - lo) * o.pad; lo -= p; hi += p; }
  const xs = v.map((_, i) => i / (v.length - 1) * w);
  const ys = v.map(x => x == null ? null : (o.invert ? (x - lo) / ((hi - lo) || 1) * h : h - (x - lo) / ((hi - lo) || 1) * h));
  let d = '', pen = false;
  ys.forEach((y, i) => { if (y == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${xs[i].toFixed(1)},${y.toFixed(1)}`; pen = true; });
  return { d, xs, ys, lo, hi };
}
function lineChart(vals, o = {}) {
  const w = o.w || W, h = o.h || 240;
  if (o.smooth) vals = smooth(vals, o.smooth);
  const p = linePath(vals, w, h, o);
  let body = '';
  if (o.area) body += `<path d="${p.d}L${w},${h + 4}L0,${h + 4}Z" fill="${o.color || 'var(--ink)'}" fill-opacity=".28"/>`;
  body += `<path d="${p.d}" fill="none" stroke="${o.color || 'var(--ink)'}" stroke-width="${o.sw || 6}" stroke-linejoin="round" stroke-linecap="round"/>`;
  if (o.avg != null) { const y = o.invert ? (o.avg - p.lo) / (p.hi - p.lo) * h : h - (o.avg - p.lo) / (p.hi - p.lo) * h; body += `<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="var(--acc)" stroke-width="4" stroke-dasharray="14 10"/>`; }
  return svg(w, h + 6, body);
}
const zoneOf = (bpm) => bpm < 100 ? 0 : bpm < 120 ? 1 : bpm < 140 ? 2 : bpm < 155 ? 3 : bpm < 170 ? 4 : 5;
function zoneTrace(vals, w = W, h = 240) {
  const p = linePath(vals, w, h, { pad: .05 }); let body = '';
  for (let i = 1; i < vals.length; i++) { if (p.ys[i] == null || p.ys[i - 1] == null) continue; body += `<line x1="${p.xs[i - 1]}" y1="${p.ys[i - 1]}" x2="${p.xs[i]}" y2="${p.ys[i]}" stroke="${ZC[zoneOf(vals[i])]}" stroke-width="8" stroke-linecap="round"/>`; }
  return svg(w, h, body);
}
function ramp(t) { const st = [[108, 182, 255], [124, 231, 168], [242, 201, 76], [255, 90, 90]]; const x = Math.max(0, Math.min(.999, t)) * (st.length - 1), i = Math.floor(x), f = x - i; return `rgb(${st[i].map((v, k) => Math.round(v + (st[i + 1][k] - v) * f))})`; }
function routeSvg(pts, size, colorBy) {
  const P = (pts || []).filter(p => Array.isArray(p) && p.length >= 2); if (!P.length) return '';
  const lat0 = P.reduce((a, p) => a + p[0], 0) / P.length, c = Math.cos(lat0 * Math.PI / 180);
  const xs = P.map(p => p[1] * c), ys = P.map(p => -p[0]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const s = (size - 40) / Math.max(maxx - minx, maxy - miny);
  const X_ = xs.map(x => 20 + (x - minx) * s), Y_ = ys.map(y => 20 + (y - miny) * s);
  let body = '';
  if (colorBy) for (let i = 1; i < P.length; i++) body += `<line x1="${X_[i - 1]}" y1="${Y_[i - 1]}" x2="${X_[i]}" y2="${Y_[i]}" stroke="${colorBy(i / P.length)}" stroke-width="12" stroke-linecap="round"/>`;
  else body = `<path d="${X_.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${Y_[i].toFixed(1)}`).join('')}" fill="none" stroke="var(--ink)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/>`;
  body += `<circle cx="${X_[0]}" cy="${Y_[0]}" r="14" fill="var(--good)"/><circle cx="${X_.at(-1)}" cy="${Y_.at(-1)}" r="14" fill="var(--bad)"/>`;
  return svg((maxx - minx) * s + 40, (maxy - miny) * s + 40, body);
}
function donut(parts, size = 420, thick = 70, centre = '') {
  const tot = parts.reduce((a, p) => a + p.v, 0); let a0 = -Math.PI / 2, body = ''; const r = size / 2 - thick / 2, cx = size / 2;
  parts.forEach(p => { if (!p.v) return; const a1 = a0 + p.v / tot * Math.PI * 2; const large = a1 - a0 > Math.PI ? 1 : 0;
    body += `<path d="M${cx + r * Math.cos(a0)},${cx + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(a1 - .01)},${cx + r * Math.sin(a1 - .01)}" fill="none" stroke="${p.c}" stroke-width="${thick}"/>`; a0 = a1; });
  return svg(size, size, body + centre);
}
function gauge(score, size = 460) {
  const r = size / 2 - 40, cx = size / 2, cy = size / 2; const a = Math.PI + score / 100 * Math.PI;
  const arc = (f, t, col, w) => `<path d="M${cx + r * Math.cos(f)},${cy + r * Math.sin(f)} A${r},${r} 0 0 1 ${cx + r * Math.cos(t)},${cy + r * Math.sin(t)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  return svg(size, size / 2 + 30, arc(Math.PI, 2 * Math.PI - .001, 'var(--track)', 46) + arc(Math.PI, a, 'var(--acc)', 46));
}
function bodyMap(primary, secondary) {
  const P = new Set(primary.map(s => s.toLowerCase())), S = new Set(secondary.map(s => s.toLowerCase()));
  const lit = (g) => P.has(g) || P.has('full body') ? ['var(--acc)', 1] : S.has(g) || S.has('full body') ? ['var(--ink)', .55] : ['var(--track)', 1];
  const R = (x, y, w, h, rx, g) => { const [f, o] = lit(g); return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" fill-opacity="${o}"/>`; };
  const fig = (x, back) => `<circle cx="${x + 110}" cy="50" r="40" fill="var(--track)"/>${R(x + 50, 100, 120, back ? 150 : 80, 26, back ? 'back' : 'chest')}${back ? '' : R(x + 62, 186, 96, 70, 18, 'core')}${R(x + 6, 104, 38, 170, 18, 'arms')}${R(x + 176, 104, 38, 170, 18, 'arms')}${R(x + 56, 264, 50, 210, 22, 'legs')}${R(x + 114, 264, 50, 210, 22, 'legs')}${LBL(x + 110, 520, back ? 'BACK' : 'FRONT', { anchor: 'middle' })}`;
  return svg(520, 530, fig(20, false) + fig(280, true));
}
function wxIcon(code, s = 120) {
  const sun = `<circle cx="${s / 2}" cy="${s / 2}" r="${s / 5}" fill="var(--acc)"/>` + [...Array(8)].map((_, i) => { const a = i * Math.PI / 4; return `<line x1="${s / 2 + Math.cos(a) * s * .3}" y1="${s / 2 + Math.sin(a) * s * .3}" x2="${s / 2 + Math.cos(a) * s * .44}" y2="${s / 2 + Math.sin(a) * s * .44}" stroke="var(--acc)" stroke-width="7" stroke-linecap="round"/>`; }).join('');
  const cloud = `<path d="M${s * .25},${s * .78} a${s * .17},${s * .17} 0 0 1 ${s * .06},-${s * .33} a${s * .22},${s * .22} 0 0 1 ${s * .42},-${s * .02} a${s * .16},${s * .16} 0 0 1 ${s * .02},${s * .35}z" fill="var(--ink)"/>`;
  return svg(s, s, code === 0 ? sun : code <= 2 ? `<g transform="translate(-14,-14)">${sun}</g>` + cloud : cloud);
}
const moon = (s = 110) => svg(s, s, `<path d="M${s * .62},${s * .1} a${s * .4},${s * .4} 0 1 0 ${s * .3},${s * .62} a${s * .32},${s * .32} 0 1 1 -${s * .3},-${s * .62}z" fill="var(--acc)"/>`);
const bigNum = (n, l, px = 230) => `<div class="disp num" style="font-size:${sz(px)}">${n}</div><div class="lab s dim" style="margin-top:12px">${l}</div>`;
const head = (t) => `<div class="lab k acc" style="margin-bottom:16px">${t}</div>`;
// a seeded random, so a piece looks the same every render
function rnd(seed) { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }
function burst(n, r1, r2, cx, cy) { let d = ''; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? r2 : r1; d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`; } return d + 'Z'; }
function wavy(n, r, amp, cx, cy) { let d = ''; for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2; const rr = r + Math.sin(a * n) * amp; d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`; } return d + 'Z'; }
const METAL = { gold: ['#FFE08A', '#E3A72F', '#9C6A12'], silver: ['#F4F6F8', '#B9C0C9', '#6E7782'], bronze: ['#F2C29A', '#C27B42', '#7A4520'] };
function medal(metal, top, mid, bot, size = 520) {
  const [l, m, dk] = METAL[metal]; const cx = size / 2, cy = size * .62, r = size * .33; const id = 'm' + metal + Math.round(size);
  return svg(size, size, `<defs><radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${l}"/><stop offset=".55" stop-color="${m}"/><stop offset="1" stop-color="${dk}"/></radialGradient></defs>
    <path d="M${cx - 110},0 L${cx - 10},0 L${cx + 30},${cy - r + 20} L${cx - 50},${cy - r + 30}Z" fill="#2E6BE6"/><path d="M${cx + 110},0 L${cx + 10},0 L${cx - 30},${cy - r + 20} L${cx + 50},${cy - r + 30}Z" fill="#D8343B"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/><circle cx="${cx}" cy="${cy}" r="${r * .82}" fill="none" stroke="${dk}" stroke-width="5" stroke-opacity=".6"/>
    ${LBL(cx, cy - r * .38, top, { anchor: 'middle', fill: dk, size: 26, w: r * 1.1 })}${LBL(cx, cy + r * .18, mid, { anchor: 'middle', fill: dk, size: r * .52, disp: 1, w: r * 1.45 })}${LBL(cx, cy + r * .5, bot, { anchor: 'middle', fill: dk, size: 26, w: r * 1.05 })}`, 'obj');
}
function rosette(top, big, bot, col = '#2E6BE6', size = 520) {
  const cx = size / 2, cy = size * .4;
  return svg(size, size, `<path d="M${cx - 70},${cy + 60} L${cx - 120},${size - 10} L${cx - 70},${size - 50} L${cx - 30},${size - 10} L${cx},${cy + 80}Z" fill="${col}"/><path d="M${cx + 70},${cy + 60} L${cx + 120},${size - 10} L${cx + 70},${size - 50} L${cx + 30},${size - 10} L${cx},${cy + 80}Z" fill="${col}"/>
    <path d="${wavy(18, size * .34, 16, cx, cy)}" fill="${col}"/><path d="${wavy(14, size * .27, 10, cx, cy)}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${size * .2}" fill="${col}"/>
    ${LBL(cx, cy - 30, top, { anchor: 'middle', fill: '#fff', size: 24, w: size * .26 })}${LBL(cx, cy + 34, big, { anchor: 'middle', fill: '#fff', size: 88, disp: 1, w: size * .36 })}${LBL(cx, cy + 70, bot, { anchor: 'middle', fill: '#fff', size: 22, w: size * .28 })}`, 'obj');
}
function laurel(size = 560) {
  const cx = size / 2, cy = size / 2, r = size * .4; let leaves = '';
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) { const a = Math.PI / 2 + side * (0.35 + i * 0.27); const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; const rot = a * 180 / Math.PI + (side > 0 ? -60 : 60);
    leaves += `<ellipse cx="${x}" cy="${y}" rx="34" ry="14" transform="rotate(${rot} ${x} ${y})" fill="var(--acc)"/>`; }
  return svg(size, size, leaves);
}
function trophy(size = 300) {
  return svg(size, size, `<path d="M${size * .25},${size * .08} H${size * .75} V${size * .35} A${size * .25},${size * .25} 0 0 1 ${size * .25},${size * .35}Z" fill="var(--acc)"/>
    <path d="M${size * .25},${size * .14} H${size * .1} V${size * .22} A${size * .16},${size * .16} 0 0 0 ${size * .28},${size * .42}" fill="none" stroke="var(--acc)" stroke-width="${size * .04}"/>
    <path d="M${size * .75},${size * .14} H${size * .9} V${size * .22} A${size * .16},${size * .16} 0 0 1 ${size * .72},${size * .42}" fill="none" stroke="var(--acc)" stroke-width="${size * .04}"/>
    <rect x="${size * .45}" y="${size * .58}" width="${size * .1}" height="${size * .16}" fill="var(--acc)"/><rect x="${size * .3}" y="${size * .74}" width="${size * .4}" height="${size * .1}" rx="6" fill="var(--acc)"/><rect x="${size * .24}" y="${size * .84}" width="${size * .52}" height="${size * .08}" rx="6" fill="var(--ink)"/>`);
}


// ---------- data helpers ----------
const e1rm = (d) => { let best = null; for (const e of d.sets || []) for (const [w, r] of e.sets) if (w && r && r <= 12) { const v = w * (1 + r / 30); if (!best || v > best.v) best = { v, w, r, name: e.name }; } return best; };
const plates = (perSide) => { const out = []; for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (perSide >= p - 1e-9) { out.push(p); perSide -= p; } return out; };
/** The heaviest barbell lift (trap bar 25 kg, a straight bar 20 kg), for the plates piece. */
const barLift = (d) => { let best = null; for (const e of d.sets || []) { if (!/deadlift|squat|bench|barbell|clean|overhead press|military|hip thrust/i.test(e.name) || /dumbbell|kettlebell|machine|smith|cable/i.test(e.name)) continue; const bar = /trap|hex/i.test(e.name) ? 25 : 20; for (const [w, r] of e.sets) if (w > bar && r && (!best || w > best.kg)) best = { kg: w, reps: r, name: e.name, bar }; } return best; };
const MONTH = (iso) => new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
const YEAR = (iso) => String(iso || '').slice(0, 4);
const H = (d) => d.hyrox;
const runKeys = (d) => H(d).segs.filter(s => s.isRun).map(s => s.key);
const vsCell = (vs) => vs == null ? '<div></div>' : `<div class="lab ${vs < 0 ? 'good' : 'badc'}" style="text-align:right">${DT(vs)}</div>`;
const nextMilestone = (n) => [10, 25, 50, 100, 250, 500].find(m => m > n) || (Math.floor(n / 100) + 1) * 100;
const HEAVY = [[575, 'a fully loaded A380 (575 t)'], [400, 'a jumbo jet (400 t)'], [150, 'a blue whale (150 t)'], [60, 'a Chieftain tank (60 t)'], [12, 'a London bus (12 t)'], [6, 'an elephant (6 t)']];
const recordLine = (r) => `${r.what}: ${r.value}${r.was ? ` <span class="good">(was ${r.was})</span>` : ''}`;

// Who a piece is offered to. `kinds` names the shapes of data a piece is built for; the
// piece also has to render without a gap (no "undefined"/"NaN") on that activity's data.
const isAct = (d) => d.kind === 'activity';
const GATES = {
  any: isAct,
  distance: (d) => isAct(d) && d.dist > 0 && !d.hyrox,
  run: (d) => isAct(d) && d.tag === 'run',
  parkrun: (d) => d.type === 'parkrun',
  hyrox: (d) => !!d.hyrox,
  strength: (d) => !!(d.sets && d.sets.length),
  sweat: (d) => !!d.hdrop,
  pb: (d) => !!d.pb,
  race: (d) => isAct(d) && (d.race || !!d.hyrox),
  roundup: (d) => d.kind === 'roundup',
};

// ---------- families and pieces ----------
const FAMILIES = [
  { id: 'words', name: 'Words' }, { id: 'numbers', name: 'Big numbers' }, { id: 'pb', name: 'PB celebrations' },
  { id: 'stamps', name: 'Stamps & context' }, { id: 'charts', name: 'Charts' }, { id: 'runs', name: 'Runs & parkrun' },
  { id: 'strength', name: 'Strength' }, { id: 'hyrox', name: 'Hyrox' }, { id: 'classes', name: 'Classes' }, { id: 'roundups', name: 'Roundups' },
];
const P = [];
const add = (fam, list) => list.forEach(p => P.push({ fam, ...p, id: fam + '-' + p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '') }));

add('words', [
  { name: 'Title alone', g: 'any', html: (d) => `<div class="disp" style="font-size:${sz(170)}">${TITLE(d)}</div>` },
  { name: 'Title + extras', g: 'any', html: (d) => `<div class="lab k acc">${d.kick}</div><div class="disp" style="font-size:${sz(128)}">${TITLE(d)}</div><div class="lab s dim" style="margin-top:14px">${day(d.date)}</div>` },
  { name: 'Title, one quiet line', g: 'any', html: (d) => `<div class="lab m">${TITLE(d)}</div>` },
  { name: 'Title, tilted sticker', g: 'any', html: (d) => `<div class="tilt"><span class="disp solid" style="font-size:${sz(110)};padding:14px 30px">${TITLE(d)}</span></div>` },
  { name: 'Type tag', g: 'any', html: (d) => `<div class="lab stamp acc" style="font-size:44px">${d.kick}</div>` },
  { name: 'Big date', g: 'any', html: (d) => { const x = new Date(d.date); return `<div class="disp" style="font-size:${sz(300)}">${pad(x.getDate())}</div><div class="lab m acc">${x.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</div>`; } },
  { name: 'Date + place line', g: 'any', html: (d) => `<div class="lab m">${day(d.date)}${d.loc ? ' · ' + d.loc : ''}</div>` },
  { name: 'Start time', g: 'any', html: (d) => { const x = new Date(d.date), h = x.getHours(); const dark = h >= 17 || h < 7; return `<div class="row" style="gap:24px;align-items:center">${dark ? moon(130) : wxIcon(0, 130)}<div><div class="disp" style="font-size:${sz(150)}">${pad(h)}:${pad(x.getMinutes())}</div><div class="lab s dim">${dark ? 'after dark' : h < 9 ? 'early start' : 'start'}</div></div></div>`; } },
  { name: 'Location pin', g: 'any', html: (d) => `<div class="row" style="gap:20px;align-items:center">${svg(70, 96, '<path d="M35 92C35 92 4 54 4 34a31 31 0 0 1 62 0c0 20-31 58-31 58z" fill="var(--acc)"/><circle cx="35" cy="34" r="12" fill="var(--inv)"/>')}<div class="disp" style="font-size:${sz(110)}">${d.loc}</div></div>` },
  { name: 'Division label', g: 'hyrox', html: (d) => `<div class="lab solid" style="font-size:44px">${H(d).division}</div>` },
  { name: 'Your words', g: 'any', html: (d) => `<div class="quote">${d.words.split(/(?<=[.!?])\s/).slice(0, 2).join(' ').slice(0, 170)}</div>` },
  { name: 'Weather', g: 'any', html: (d) => `<div class="row" style="gap:28px;align-items:center">${wxIcon(d.weather.weatherCode, 150)}<div class="col"><div class="disp" style="font-size:${sz(150)}">${Math.round(d.weather.tempC)}°</div><div class="lab s dim">${d.weather.weatherDescription} · ${d.weather.windDirection} ${Math.round(d.weather.windSpeedKph)} kph</div></div></div>` },
  { name: 'Calories, as food', g: 'any', html: (d) => `<div class="disp" style="font-size:${sz(170)}">${d.kcal} kcal</div><div class="lab m acc" style="margin-top:12px">${d.cal}</div>` },
]);

add('numbers', [
  { name: 'Time', g: 'any', html: (d) => bigNum(T(d.dur), 'Time') },
  { name: 'Distance', g: 'distance', html: (d) => bigNum(`${km(d.dist)}<small>km</small>`, 'Distance') },
  { name: 'Pace', g: 'distance', html: (d) => bigNum(`${paceOf(d.pace)}<small>/km</small>`, 'Average pace') },
  { name: 'Heart rate', g: 'any', html: (d) => bigNum(`${d.hr}<small>bpm</small>`, `Average${d.maxhr ? ' · max ' + d.maxhr : ''}`) },
  { name: 'Calories', g: 'any', html: (d) => bigNum(`${d.kcal}<small>kcal</small>`, 'Burned') },
  { name: 'Climb', g: 'distance', html: (d) => bigNum(`${Math.round(d.elev.totalGainM)}<small>m</small>`, `Climbed · top ${Math.round(d.elev.maxAltitudeM)} m`) },
  { name: 'Power', g: 'distance', html: (d) => bigNum(`${d.power.avgWatts}<small>W</small>`, `Average${d.power.normalizedPower ? ' · NP ' + d.power.normalizedPower : ''}${d.power.maxWatts ? ' · max ' + d.power.maxWatts : ''}`) },
  { name: 'Volume lifted', g: 'strength', html: (d) => bigNum(`${N(d.volume)}<small>kg</small>`, `${d.nsets} sets · ${d.reps} reps`) },
  { name: 'The four', g: 'distance', wide: 1, html: (d) => `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:20px">${[[km(d.dist), 'km'], [T(d.dur), 'time'], [paceOf(d.pace), '/km'], [d.hr, 'avg hr']].map(([n, l]) => `<div><div class="disp" style="font-size:${sz(110)}">${n}</div><div class="lab s dim">${l}</div></div>`).join('')}</div>` },
  { name: 'Numbers stacked', g: 'any', html: (d) => [[T(d.dur), 'time'], [`${d.hr}`, 'avg bpm'], [`${d.kcal}`, 'kcal']].map(([n, l]) => `<div class="row" style="gap:20px;align-items:baseline;margin-bottom:8px"><div class="disp" style="font-size:${sz(130)}">${n}</div><div class="lab s acc">${l}</div></div>`).join('') },
  { name: 'Numbers, one line', g: 'any', html: (d) => `<div class="lab m">${[d.dist ? km(d.dist) + ' km' : '', d.dur ? T(d.dur) : '', d.pace && d.dist ? paceOf(d.pace) + '/km' : '', d.hr ? d.hr + ' bpm' : '', !d.dist && d.kcal ? d.kcal + ' kcal' : ''].filter(Boolean).join(' · ')}</div>` },
]);

add('pb', [
  { name: 'Medal', g: 'pb', html: (d) => `<div class="row" style="align-items:center;gap:24px">${medal('gold', 'NEW PB', d.pb.value, d.pb.what.toUpperCase(), 420)}</div>` },
  { name: 'Rank rosette', g: 'run', html: (d) => { const r = (d.ranks || []).filter(x => x.rank > 1 && x.rank <= 10).sort((a, b) => a.rank - b.rank)[0]; return rosette(r.d.toUpperCase(), `${r.rank}${['th', 'st', 'nd', 'rd'][r.rank % 10 > 3 || [11, 12, 13].includes(r.rank % 100) ? 0 : r.rank % 10]}`, `FASTEST OF ${r.of}`, '#7C3AED', 460); } },
  { name: 'Finisher patch', g: 'race', html: (d) => { const name = (d.hyrox ? d.hyrox.event : TITLE(d)).toUpperCase(), sub = d.hyrox ? d.hyrox.division.toUpperCase() : MONTH(d.date).toUpperCase();
      return `<div style="transform:rotate(-6deg)">${svg(640, 330, `<rect x="10" y="10" width="620" height="310" rx="44" fill="#151515"/><rect x="30" y="30" width="580" height="270" rx="30" fill="none" stroke="#F2C94C" stroke-width="5" stroke-dasharray="14 10"/>${LBL(320, 98, 'FINISHER', { anchor: 'middle', fill: '#F2C94C', size: 34, w: 520 })}${LBL(320, 200, T(d.dur), { anchor: 'middle', fill: '#fff', size: 120, disp: 1, w: 540 })}${LBL(320, 252, name, { anchor: 'middle', fill: '#fff', size: 30, w: 520 })}${LBL(320, 288, sub, { anchor: 'middle', fill: '#aaa', size: 22, w: 480 })}`, 'obj')}</div>`; } },
  { name: 'Wax seal', g: 'pb', html: (d) => `<div class="row" style="align-items:center;gap:30px">${svg(320, 320, `<path d="${wavy(16, 140, 10, 160, 160)}" fill="#B3262E"/><circle cx="160" cy="160" r="104" fill="#8F1C23"/><circle cx="160" cy="160" r="104" fill="none" stroke="#D8545B" stroke-width="4"/>${LBL(160, 196, 'PB', { anchor: 'middle', fill: '#F7D9A8', size: 110, disp: 1, w: 170 })}`, 'obj')}<div><div class="lab s acc">${d.pb.what}</div><div class="disp" style="font-size:${sz(150)}">${d.pb.value}</div><div class="lab s good">${d.pb.delta}</div></div></div>` },
  { name: 'Trophy', g: 'pb', html: (d) => `<div class="row" style="align-items:center;gap:20px">${trophy(260)}<div><div class="lab k acc">${d.pb.short}</div><div class="disp" style="font-size:${sz(150)}">${d.pb.value}</div><div class="lab s dim">was ${d.pb.was}</div></div></div>` },
  { name: 'Was → now', g: 'pb', html: (d) => `<div class="lab k acc">${d.pb.what}</div><div class="disp dim strike" style="font-size:${sz(120)}">${d.pb.was}</div><div class="disp" style="font-size:${sz(210)}">${d.pb.value}</div><div class="lab solid k" style="margin-top:12px">${d.pb.delta}</div>` },
  { name: 'Confetti', g: 'pb', html: (d) => { const r = rnd(7); const cols = ['#F2C94C', '#FF5A5A', '#6CB6FF', '#7CE7A8', '#FF9AD5', '#fff']; let bits = ''; for (let i = 0; i < 70; i++) { const x = r() * 900, y = r() * 420, w = 12 + r() * 16, h = 6 + r() * 10; bits += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${cols[i % cols.length]}" transform="rotate(${r() * 180} ${x} ${y})"/>`; }
      return `<div style="position:relative;width:900px;height:420px"><div style="position:absolute;inset:0">${svg(900, 420, bits)}</div><div style="position:absolute;left:0;right:0;top:90px;text-align:center"><div class="lab k acc fitw">${d.pb.what} · PB</div><div class="disp fitw" style="font-size:${sz(200)}">${d.pb.value}</div></div></div>`; } },
  { name: 'Laurel wreath', g: 'pb', html: (d) => `<div style="position:relative;width:560px;height:560px">${laurel(560)}<div style="position:absolute;inset:0 130px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center"><div class="lab s acc fitw">${d.pb.short}</div><div class="disp fitw" style="font-size:${sz(130)}">${d.pb.value}</div><div class="lab s good fitw">${d.pb.delta}</div></div></div>` },
  { name: 'Foil sticker', g: 'pb', html: (d) => `<div class="holo" style="transform:rotate(4deg);display:inline-block"><div class="lab k">${d.pb.short}</div><div class="disp" style="font-size:${sz(160)}">${d.pb.value}</div></div>` },
  { name: 'Neon sign', g: 'pb', html: (d) => `<div class="neon-box" style="display:inline-block"><div class="neon" style="font-size:${sz(130)}">New PB</div><div class="neon" style="font-size:${sz(90)};text-shadow:0 0 8px #fff, 0 0 22px #4ff3ff, 0 0 44px #4ff3ff !important">${d.pb.value}</div></div>` },
  { name: 'Race bib', g: 'race', html: (d) => { const name = (d.hyrox ? 'Hyrox ' + d.hyrox.event : TITLE(d)).toUpperCase(), sub = d.hyrox ? d.hyrox.division : d.pb ? `${d.pb.delta} on last time` : d.kick;
      return `<div class="bib" style="transform:rotate(-3deg)"><span class="hole" style="left:18px;top:18px"></span><span class="hole" style="right:18px;top:18px"></span><span class="hole" style="left:18px;bottom:18px"></span><span class="hole" style="right:18px;bottom:18px"></span>
      <div class="top lab s" style="padding-left:56px;padding-right:56px"><span class="fitw" style="max-width:520px;overflow:hidden">${name}</span><span>${YEAR(d.date)}</span></div><div class="mid"><div class="disp" style="font-size:${sz(230)};color:#111">${T(d.dur)}</div><div class="lab s" style="color:#555">${sub}</div></div></div>`; } },
  { name: 'PB chase', g: 'hyrox', wide: 1, html: (d) => { const h = H(d), pb = h.pbRace.total, t = h.total; if (!(t > pb)) throw new Error('a PB'); return `<div class="lab k acc">Chasing ${T(pb)}</div><div class="disp" style="font-size:${sz(170)}">${T(t - pb)} to find</div><div class="meter" style="height:44px"><i style="width:${pb / t * 100}%"></i></div><div class="lab s dim">${(pb / t * 100).toFixed(1)}% of the way · PB set at ${h.pbRace.event}, ${MONTH(h.pbRace.date)}</div>`; } },
]);

add('stamps', [
  { name: 'PB stamp', g: 'pb', html: (d) => `<div class="lab solid" style="font-size:50px">★ PB · ${d.pb.what} ${d.pb.value}</div>` },
  { name: 'vs PB', g: 'hyrox', html: (d) => { const h = H(d); return `<div class="lab stamp ${h.total < h.pbTotal ? 'good' : 'badc'}" style="font-size:44px">${DT(h.total - h.pbTotal)} vs PB ${T(h.pbTotal)}</div>`; } },
  { name: 'vs last time', g: 'race', html: (d) => `<div class="lab stamp ${d.dur < d.prev.dur ? 'good' : 'badc'}" style="font-size:44px">${DT(d.dur - d.prev.dur)} on ${YEAR(d.prev.date)}</div>` },
  { name: 'Race rank', g: 'race', html: (d) => d.hyrox ? `<div class="row">${[[`#${H(d).overallRank}`, 'overall'], [`#${H(d).ageGroupRank}`, 'age group']].map(([n, l]) => `<div>${bigNum(n, l, 170)}</div>`).join('')}</div>` : bigNum(`${d.parkrun.position}<small>th</small>`, 'finisher') },
  { name: 'Parkrun position', g: 'parkrun', html: (d) => bigNum(`#${d.parkrun.position}`, `finisher · ${d.loc || 'parkrun'}`) },
  { name: 'Lifetime milestone', g: 'run', wide: 1, html: (d) => { const m = d.milestone; return `<div class="disp" style="font-size:${sz(150)}">${N(m.lifetimeDistanceKm)} km</div><div class="meter"><i style="width:${m.lifetimeDistanceKm / m.nextMilestoneKm * 100}%"></i></div><div class="lab s dim">run all-time · ${(m.nextMilestoneKm - m.lifetimeDistanceKm).toFixed(1)} km to ${N(m.nextMilestoneKm)}</div>`; } },
  { name: 'Weekly goal', g: 'any', wide: 1, html: (d) => { const g = d.goal; return `<div class="lab k acc">This week</div><div class="disp" style="font-size:${sz(140)}">${g.current.toFixed(1)} / ${g.target}${g.unit ? ' ' + g.unit : ' km'}</div><div class="meter"><i style="width:${Math.min(100, g.current / g.target * 100)}%"></i></div>`; } },
  { name: 'Effort gauge', g: 'any', html: (d) => `<div style="position:relative">${gauge(d.effort.score)}<div style="position:absolute;left:0;right:0;top:130px;text-align:center"><div class="disp" style="font-size:${sz(130)}">${d.effort.score}</div><div class="lab s acc">${d.effort.band}</div></div></div>` },
  { name: 'Recovery', g: 'any', html: (d) => bigNum(`${d.recovery.hoursToRecover}<small>h</small>`, 'to recover') },
  { name: 'Training balance', g: 'any', wide: 1, html: (d) => { const r = d.recovery.acuteChronicRatio, x = Math.min(1, r / 2) * 100, note = String(d.recovery.alertText || '').split('— ')[1] || ''; return `<div class="lab k acc">Load this week vs your usual</div><div style="position:relative;height:50px;margin:26px 0 12px;background:linear-gradient(90deg,#6CB6FF 0 40%,#7CE7A8 40% 65%,#F2C94C 65% 75%,#FF5A5A 75%)"><div style="position:absolute;left:${x}%;top:-16px;bottom:-16px;width:10px;background:var(--ink);box-shadow:var(--sh)"></div></div><div class="row" style="justify-content:space-between"><div class="disp" style="font-size:${sz(110)}">${r.toFixed(2)}</div><div class="lab m">${note}</div></div>`; } },
  { name: 'Week strip', g: 'any', wide: 1, html: (d) => { const me = String(d.date).slice(0, 10); const col = (t) => ({ run: '#F2C94C', strength: '#fff', pilates: '#FF9AD5', hybrid: '#FF9A5A', class: '#6CB6FF', spin: '#7CE7A8', yoga: '#C99AFF' }[t] || '#aaa');
      return `<div class="lab k acc">My week</div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:14px;margin-top:14px">${d.week.map((x, i) => `<div style="text-align:center"><div class="lab s ${x.k === me ? 'acc' : 'dim'}">${'MTWTFSS'[i]}</div><div style="height:130px;margin-top:8px;border:4px solid ${x.k === me ? 'var(--acc)' : 'var(--track)'};display:flex;flex-direction:column;gap:6px;padding:8px;justify-content:flex-end">${x.tags.slice(0, 4).map(t => `<div style="height:22px;background:${col(t)}"></div>`).join('')}</div></div>`).join('')}</div>`; } },
  { name: 'Year so far', g: 'any', wide: 1, html: (d) => `<div class="lab k acc">${d.year.y} so far</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:10px">${[[N(d.year.sessions), 'sessions'], [N(d.year.km), 'km'], [N(d.year.hours), 'hours']].map(([n, l]) => `<div><div class="disp" style="font-size:${sz(130)}">${n}</div><div class="lab s dim">${l}</div></div>`).join('')}</div>` },
]);

add('charts', [
  { name: 'Heart rate trace', g: 'any', wide: 1, html: (d) => head('Heart rate') + lineChart(d.series.heartRate, { area: 1, pad: .05 }) },
  { name: 'Heart rate, by zone', g: 'any', wide: 1, html: (d) => head(`Heart rate · ${d.hr} avg`) + zoneTrace(d.series.heartRate) },
  { name: 'Zones bar', g: 'any', wide: 1, html: (d) => { const z = d.zones, t = z.reduce((a, b) => a + b, 0); if (!t) throw new Error('no zones'); return head('Time in zones') + `<div style="display:flex;height:70px">${z.map((m, i) => m ? `<div style="width:${m / t * 100}%;background:${ZC[i]}"></div>` : '').join('')}</div><div class="row" style="gap:26px;margin-top:16px">${z.map((m, i) => m ? `<div class="lab s"><span style="color:${ZC[i]}">■</span> ${ZN[i]} ${m}′</div>` : '').join('')}</div>`; } },
  { name: 'Zones columns', g: 'any', html: (d) => { const z = d.zones, mx = Math.max(...z); if (!mx) throw new Error('no zones'); return svg(720, 420, z.map((m, i) => `<rect x="${i * 120}" y="${340 - m / mx * 300}" width="90" height="${m / mx * 300}" fill="${ZC[i]}"/>${LBL(i * 120 + 45, 390, `Z${i}`, { anchor: 'middle' })}${LBL(i * 120 + 45, 330 - m / mx * 300, m + '′', { anchor: 'middle', fill: 'var(--ink)' })}`).join('')); } },
  { name: 'Zones donut', g: 'any', html: (d) => { const t = d.zones.reduce((a, b) => a + b, 0), top = d.zones.indexOf(Math.max(...d.zones)); if (!t) throw new Error('no zones'); return `<div style="position:relative;width:440px">${donut(d.zones.map((v, i) => ({ v, c: ZC[i] })), 440, 64)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center"><div class="disp" style="font-size:${sz(110)}">${Math.round(d.zones[top] / t * 100)}%</div><div class="lab s" style="color:${ZC[top]}">${ZN[top]}</div></div></div>`; } },
  { name: 'Pace line', g: 'distance', wide: 1, html: (d) => head(`Pace · avg ${paceOf(d.pace)}/km`) + lineChart(d.series.speedMs.map(s => s > 1.5 ? 1000 / s : null), { invert: 1, pad: .1, avg: d.pace, smooth: 4 }) },
  { name: 'Elevation profile', g: 'distance', wide: 1, html: (d) => head(`Elevation · ${Math.round(d.elev.totalGainM)} m up`) + lineChart(d.series.altitudeM, { h: 200, area: 1, pad: .1, smooth: 3 }) },
  { name: 'Power trace', g: 'any', wide: 1, html: (d) => head(`Power · ${d.power.avgWatts} W avg`) + lineChart(d.series.powerW, { h: 220, pad: .05, avg: d.power.avgWatts, smooth: 3 }) },
  { name: 'Cadence', g: 'any', wide: 1, html: (d) => head(`Cadence · ${d.tag === 'run' ? d.cadence.avgRpm * 2 + ' spm' : d.cadence.avgRpm + ' rpm'}`) + lineChart(d.series.cadenceRpm, { h: 200, pad: .1, color: 'var(--acc)', smooth: 3 }) },
  { name: 'Km splits', g: 'distance', wide: 1, html: (d) => { const mx = Math.max(...d.splits), best = Math.min(...d.splits); if (d.splits.length < 2) throw new Error('one split'); return `<div class="bars">${d.splits.slice(0, 22).map((s, i) => `<div class="br" style="grid-template-columns:70px 1fr 130px"><div class="lab dim">${i + 1}</div><div class="track"><i style="width:${s / mx * 100}%;${s === best ? 'background:var(--acc)' : ''}"></i></div><div class="lab" style="text-align:right">${paceOf(s)}</div></div>`).join('')}</div>`; } },
  { name: 'Splits, coloured by heart rate', g: 'distance', wide: 1, html: (d) => { const mx = Math.max(...d.splits), n = Math.min(d.splits.length, 22), bw = W / n; if (!d.kmhr || !d.kmhr.some(Boolean) || n < 2) throw new Error('no km heart rate'); return svg(W, 330, d.splits.slice(0, n).map((s, i) => { const h = s / mx * 260; return `<rect x="${i * bw}" y="${270 - h}" width="${bw - 12}" height="${h}" fill="${ZC[zoneOf(d.kmhr[i] || d.hr)]}"/>${LBL(i * bw + (bw - 12) / 2, 310, i + 1, { anchor: 'middle' })}`; }).join('')); } },
  { name: 'Best efforts ladder', g: 'run', html: (d) => d.best.slice(0, 5).map(([n, t]) => `<div class="row" style="gap:24px;align-items:baseline;margin-bottom:6px"><div class="lab m acc" style="width:200px">${n}</div><div class="disp" style="font-size:${sz(100)}">${T(t)}</div></div>`).join('') },
  { name: 'Route', g: 'distance', html: (d) => routeSvg(d.route, 640) },
  { name: 'Route, coloured by pace', g: 'distance', html: (d) => { const sp = d.series.speedMs, ok = sp.filter(s => s > 1.5), lo = Math.min(...ok), hi = Math.max(...ok); return routeSvg(d.route, 640, (t) => ramp((sp[Math.floor(t * sp.length)] - lo) / (hi - lo))) + `<div class="lab s dim" style="margin-top:10px"><span style="color:${ramp(0)}">■</span> slower → <span style="color:${ramp(1)}">■</span> faster</div>`; } },
  { name: 'Route over climb', g: 'distance', wide: 1, html: (d) => `<div class="row" style="align-items:flex-end;gap:30px">${routeSvg(d.route, 380)}<div style="flex:1">${head(`${km(d.dist)} km · ${Math.round(d.elev.totalGainM)} m up`)}${lineChart(d.series.altitudeM, { w: 500, h: 160, area: 1, pad: .1, smooth: 3 })}</div></div>` },
]);

add('runs', [
  { name: 'Parkrun line', g: 'parkrun', html: (d) => `<div class="lab m">${d.parkrun.finishTime} · ${d.parkrun.position}th · ${d.parkrun.ageGrade} age grade</div>` },
  { name: 'Parkrun history', g: 'parkrun', wide: 1, html: (d) => { const h = d.history, ts = h.map(x => x[1]), best = Math.min(...ts); if (h.length < 3) throw new Error('short history'); const p = linePath(ts, W, 260, { invert: 1, pad: .1 });
      return head(`${h.length} parkruns · PB ${T(best)}`) + svg(W, 270, ts.map((t, i) => `<circle cx="${p.xs[i]}" cy="${p.ys[i]}" r="${i === ts.length - 1 ? 16 : 7}" fill="${i === ts.length - 1 ? 'var(--acc)' : t === best ? 'var(--good)' : 'var(--ink)'}"/>`).join('')) + `<div class="lab s dim" style="margin-top:8px"><span class="acc">●</span> today ${T(ts[ts.length - 1])}${ts[ts.length - 1] <= best ? ' · PB' : ''}</div>`; } },
  { name: 'Countdown to the next milestone', g: 'parkrun', wide: 1, html: (d) => { const n = d.parkrun.totalParkruns || d.history.length, m = nextMilestone(n), cells = Math.min(m, 100), done = Math.round(n / m * cells); return `<div class="row" style="justify-content:space-between;align-items:baseline"><div class="disp" style="font-size:${sz(150)}">${m - n} to go</div><div class="lab m acc">#${n} of ${m}</div></div><div style="display:grid;grid-template-columns:repeat(${cells > 50 ? 20 : 10},1fr);gap:${cells > 50 ? 6 : 10}px;margin-top:20px">${[...Array(cells)].map((_, i) => `<div style="aspect-ratio:1;${i < done ? `background:${i === done - 1 ? 'var(--acc)' : 'var(--ink)'}` : 'border:4px solid var(--track)'}"></div>`).join('')}</div>`; } },
  { name: 'Parkrun tourist', g: 'parkrun', wide: 1, html: (d) => { const v = Object.entries(d.venues).sort((a, b) => b[1] - a[1]); return `<div class="row" style="align-items:baseline;gap:24px"><div class="disp" style="font-size:${sz(180)}">${v.length}</div><div class="lab m acc">parkrun course${v.length > 1 ? 's' : ''}</div></div><div style="margin-top:16px">${v.slice(0, 16).map(([n, c]) => `<span class="lab chip ${c > 5 ? 'on' : ''}" style="font-size:28px">${n}${c > 1 ? ' ×' + c : ''}</span>`).join('')}</div>`; } },
  { name: 'Then vs now', g: 'race', wide: 1, html: (d) => head(TITLE(d)) + `<div class="row" style="gap:60px">${[[YEAR(d.prev.date), d.prev.dur, 'dim'], [YEAR(d.date), d.dur, '']].map(([y, t, c]) => `<div class="${c}"><div class="lab m">${y}</div><div class="disp" style="font-size:${sz(170)}">${T(t)}</div></div>`).join('')}</div><div class="lab solid" style="font-size:40px;margin-top:20px">${T(Math.abs(d.prev.dur - d.dur))} ${d.dur < d.prev.dur ? 'faster' : 'slower'}</div>` },
  { name: 'Ghost splits', g: 'race', wide: 1, html: (d) => { const n = Math.min(d.splits.length, d.prev.splits.length, 22), a = d.splits.slice(0, n), b = d.prev.splits.slice(0, n), mx = Math.max(...a, ...b), bw = W / n; if (n < 2) throw new Error('no splits'); return head(`Every km, ${YEAR(d.date)} vs ${YEAR(d.prev.date)}`) + svg(W, 320, a.map((s, i) => `<rect x="${i * bw}" y="${280 - b[i] / mx * 260}" width="${bw - 14}" height="${b[i] / mx * 260}" fill="none" stroke="var(--dim)" stroke-width="4" stroke-dasharray="8 6"/><rect x="${i * bw + 10}" y="${280 - s / mx * 260}" width="${bw - 34}" height="${s / mx * 260}" fill="var(--acc)"/>${LBL(i * bw + bw / 2 - 7, 314, i + 1, { anchor: 'middle' })}`).join('')) + `<div class="lab s dim">▮ ${YEAR(d.date)} &nbsp; ┆ ${YEAR(d.prev.date)}</div>`; } },
  { name: 'Split shape', g: 'distance', html: (d) => { const s = d.splits, h = Math.floor(s.length / 2); if (h < 1) throw new Error('short'); const a = s.slice(0, h).reduce((x, y) => x + y, 0), b = s.slice(h, h * 2).reduce((x, y) => x + y, 0), diff = b - a; const label = Math.abs(diff) < 15 ? 'Even split' : diff < 0 ? 'Negative split' : 'Positive split'; return `<div class="lab solid m">${label}</div><div class="lab m" style="margin-top:14px">1st half ${T(a)} · 2nd ${T(b)} <span class="${diff < 0 ? 'good' : 'badc'}">(${DT(diff)})</span></div>`; } },
  { name: 'Fastest km', g: 'distance', html: (d) => { const best = Math.min(...d.splits), kms = d.splits.map((s, i) => s === best ? i + 1 : 0).filter(Boolean); return bigNum(`${paceOf(best)}<small>/km</small>`, `Fastest km · km ${kms.join(' & ')}`); } },
  { name: 'Effort rank', g: 'run', wide: 1, html: (d) => d.ranks.slice(0, 6).map(r => `<div class="row" style="justify-content:space-between;align-items:baseline;margin-bottom:8px"><div class="lab m">${r.d} <span class="dim">${T(r.t)}</span></div><div class="disp" style="font-size:${sz(80)}">${r.rank}<span class="lab s dim"> of ${r.of}</span></div></div>`).join('') },
  { name: 'Age grade', g: 'parkrun', html: (d) => bigNum(d.parkrun.ageGrade, 'Age grade') },
]);

add('strength', [
  { name: 'Top sets', g: 'strength', wide: 1, html: (d) => { const rows = d.sets.filter(e => e.sets.some(x => x[0] && x[1])).slice(0, 5); if (!rows.length) throw new Error('no weights'); return rows.map(e => { const top = e.sets.filter(x => x[1]).reduce((a, b) => b[0] > a[0] ? b : a); return `<div class="row" style="justify-content:space-between;gap:20px;margin-bottom:8px"><div class="lab m">${e.name}</div><div class="disp" style="font-size:${sz(80)}">${top[0]} kg × ${top[1]}</div></div>`; }).join(''); } },
  { name: 'Heaviest lift', g: 'strength', html: (d) => { const t = d.sets.flatMap(e => e.sets.map(x => [x[0], x[1], e.name])).filter(x => x[0] && x[1]).reduce((a, b) => b[0] > a[0] ? b : a); return bigNum(`${t[0]}<small>kg × ${t[1]}</small>`, t[2], 240); } },
  { name: 'Plates on the bar', g: 'strength', wide: 1, html: (d) => { const b = barLift(d), side = plates((b.kg - b.bar) / 2); const PH = { 25: 260, 20: 240, 15: 210, 10: 180, 5: 140, 2.5: 110, 1.25: 90 }, C = { 25: '#D8343B', 20: '#2E6BE6', 15: '#F2C94C', 10: '#3CB371', 5: '#fff', 2.5: '#222', 1.25: '#999' };
      let x = 380, L = '', R = ''; side.forEach(p => { const w = p >= 10 ? 46 : 30; L += `<rect x="${x - w}" y="${150 - PH[p] / 2}" width="${w}" height="${PH[p]}" rx="6" fill="${C[p]}" stroke="#111" stroke-width="3"/>`; R += `<rect x="${920 - x}" y="${150 - PH[p] / 2}" width="${w}" height="${PH[p]}" rx="6" fill="${C[p]}" stroke="#111" stroke-width="3"/>`; x -= w + 4; });
      return head(`${b.name} · ${b.kg} kg × ${b.reps}`) + svg(W, 300, `<rect x="40" y="140" width="840" height="20" rx="8" fill="#bbb" stroke="#111" stroke-width="3"/>${L}${R}`, 'obj') + `<div class="lab s dim" style="margin-top:8px">${b.bar} kg bar + ${side.join(' + ')} a side</div>`; } },
  { name: 'Estimated max', g: 'strength', html: (d) => { const b = e1rm(d); return bigNum(`${Math.round(b.v)}<small>kg</small>`, `Est. 1-rep max · ${b.name} (${b.w}×${b.r})`, 220); } },
  { name: 'Set ladder', g: 'strength', wide: 1, html: (d) => { const e = d.sets.find(x => x.sets.some(s => s[0] && s[1]) && x.sets.length > 1); const top = Math.max(...e.sets.map(x => x[0])); return `<div class="lab m acc" style="margin-bottom:16px">${e.name}</div>${e.sets.map(x => `<span class="lab chip ${x[0] === top ? 'on' : ''}">${x[0]}×${x[1]}</span>`).join('')}`; } },
  { name: 'Rep tally', g: 'strength', wide: 1, html: (d) => { const n = Math.min(d.reps, 200); let b = '', g = 0; for (let i = 0; i < n; i += 5) { const k = Math.min(5, n - i), x0 = (g % 7) * 128, y0 = Math.floor(g / 7) * 110; for (let j = 0; j < Math.min(4, k); j++) b += `<line x1="${x0 + j * 22}" y1="${y0}" x2="${x0 + j * 22}" y2="${y0 + 80}" stroke="var(--ink)" stroke-width="8" stroke-linecap="round"/>`; if (k === 5) b += `<line x1="${x0 - 12}" y1="${y0 + 60}" x2="${x0 + 80}" y2="${y0 + 16}" stroke="var(--acc)" stroke-width="8" stroke-linecap="round"/>`; g++; }
      return head(`${d.reps} reps`) + svg(W, Math.ceil(g / 7) * 110, b); } },
  { name: 'Volume, in cars', g: 'strength', wide: 1, html: (d) => { const cars = d.volume / 1500, car = (x, f) => `<g transform="translate(${x},0)" opacity="${f}"><rect x="0" y="40" width="200" height="60" rx="18" fill="var(--ink)"/><path d="M40 40 L70 6 H140 L170 40Z" fill="var(--ink)"/><circle cx="45" cy="102" r="22" fill="var(--acc)"/><circle cx="155" cy="102" r="22" fill="var(--acc)"/></g>`;
      if (cars < .5 || cars > 4) throw new Error('out of range'); return `<div class="disp" style="font-size:${sz(150)}">${N(d.volume)} kg</div><div class="lab m acc" style="margin:8px 0 18px">≈ ${cars.toFixed(1)} family cars</div>` + svg(W, 130, [...Array(Math.ceil(cars))].map((_, i) => car(i * 230, i < Math.floor(cars) ? 1 : .35)).join('')); } },
  { name: 'Volume by exercise', g: 'strength', wide: 1, html: (d) => { const v = d.sets.map(e => [e.name, e.sets.reduce((a, x) => a + x[0] * x[1], 0)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6), mx = v[0][1]; return head('Where the kilos went') + v.map(([n, kg]) => `<div class="br" style="grid-template-columns:330px 1fr 140px;margin-bottom:10px"><div class="lab" style="font-size:24px">${n}</div><div class="track"><i style="width:${kg / mx * 100}%;background:var(--acc)"></i></div><div class="lab" style="text-align:right">${N(kg)}</div></div>`).join(''); } },
  { name: 'Every exercise', g: 'strength', html: (d) => d.sets.slice(0, 12).map(e => `<div class="lab s" style="margin-bottom:8px">${e.name} <span class="acc">× ${e.sets.length}</span></div>`).join('') },
  { name: 'Muscles worked', g: 'any', html: (d) => bodyMap(d.muscles.primary, d.muscles.secondary) + `<div class="lab s" style="margin-top:8px"><span class="acc">■</span> ${d.muscles.primary.join(', ')}${d.muscles.secondary.length ? ` &nbsp; <span style="opacity:.55">■</span> ${d.muscles.secondary.slice(0, 3).join(', ')}` : ''}</div>` },
  { name: 'PBs list', g: 'any', wide: 1, html: (d) => { const r = (d.records || []).filter(x => x.was && /heaviest|1rm|fastest/i.test(x.type)).slice(0, 5); if (!r.length) throw new Error('no records'); return head('Personal bests') + r.map(x => `<div class="lab m" style="margin-bottom:8px">★ ${recordLine(x)}</div>`).join(''); } },
  { name: 'Year lifted', g: 'strength', html: (d) => { const t = d.year.kg / 1000, c = HEAVY.find(([w]) => t > w); if (!c) throw new Error('light'); return `<div class="disp" style="font-size:${sz(200)}">${Math.round(t)} t</div><div class="lab m acc">lifted in ${d.year.y}</div><div class="lab s dim" style="margin-top:8px">heavier than ${c[1]}</div>`; } },
]);

add('hyrox', [
  { name: 'Total + rank', g: 'hyrox', html: (d) => { const h = H(d); return `<div class="disp" style="font-size:${sz(220)}">${T(h.total)}</div>${h.pbTotal ? `<div class="lab stamp ${h.total < h.pbTotal ? 'good' : 'badc'} k" style="margin-top:16px">${DT(h.total - h.pbTotal)} vs PB ${T(h.pbTotal)}</div>` : ''}${h.overallRank ? `<div class="lab s dim" style="margin-top:14px">#${h.overallRank} overall${h.ageGroupRank ? ` · #${h.ageGroupRank} age group` : ''}</div>` : ''}`; } },
  { name: 'Splits list', g: 'hyrox', tall: 1, wide: 1, html: (d) => { const s = H(d).segs, mx = Math.max(...s.map(x => x.sec)); return `<div class="bars">${s.map(x => `<div class="br" style="grid-template-columns:220px 1fr 100px 110px"><div class="lab">${x.label}</div><div class="track"><i style="width:${x.sec / mx * 100}%;${x.isRun ? 'background:var(--acc)' : ''}"></i></div><div class="lab" style="text-align:right">${T(x.sec)}</div>${vsCell(x.vs)}</div>`).join('')}</div>`; } },
  { name: 'Runs only', g: 'hyrox', wide: 1, html: (d) => { const r = H(d).segs.filter(s => s.isRun), mx = Math.max(...r.map(s => s.sec)); return head(`The ${r.length} runs · ${T(H(d).runSeconds)}`) + `<div class="bars">${r.map(s => `<div class="br" style="grid-template-columns:150px 1fr 100px 110px"><div class="lab">${s.label}</div><div class="track"><i style="width:${s.sec / mx * 100}%;background:var(--acc)"></i></div><div class="lab" style="text-align:right">${T(s.sec)}</div>${vsCell(s.vs)}</div>`).join('')}</div>`; } },
  { name: 'Stations only', g: 'hyrox', wide: 1, html: (d) => { const r = H(d).segs.filter(s => !s.isRun), mx = Math.max(...r.map(s => s.sec)); return head(`The ${r.length} stations · ${T(H(d).stationSeconds)}`) + `<div class="bars">${r.map(s => `<div class="br" style="grid-template-columns:270px 1fr 100px 110px"><div class="lab">${s.label}</div><div class="track"><i style="width:${s.sec / mx * 100}%"></i></div><div class="lab" style="text-align:right">${T(s.sec)}</div>${vsCell(s.vs)}</div>`).join('')}</div>`; } },
  { name: 'Effective pace, every run', g: 'hyrox', wide: 1, html: (d) => { const h = H(d), ks = runKeys(d), pb = h.paceBest && h.paces.overall < h.paceBest; return `<div class="row" style="justify-content:space-between;align-items:baseline">${head('Running pace, run by run')}<div class="lab solid s">${paceOf(h.paces.overall)}/km overall${pb ? ' · PB' : ''}</div></div>` + `<div class="bars" style="margin-top:6px">${ks.map((k, i) => { const p = h.paces.runs[k], b = h.runBest[k], better = b && p < b; return `<div class="br" style="grid-template-columns:120px 1fr 170px 150px"><div class="lab">Run ${i + 1}</div><div class="track"><i style="width:${Math.max(5, (1 - (p - 240) / 200) * 100)}%;background:${better ? 'var(--acc)' : 'var(--st)'}"></i></div><div class="lab" style="text-align:right">${paceOf(p)}/km</div>${b ? `<div class="lab ${better ? 'good' : 'badc'}" style="text-align:right">${better ? '★ ' : ''}${DT(p - b)}</div>` : '<div></div>'}</div>`; }).join('')}</div>`; } },
  { name: 'The fade', g: 'hyrox', wide: 1, html: (d) => { const h = H(d), ks = runKeys(d), a = ks.map(k => h.paces.runs[k]), b = ks.map(k => h.ghost.runs[k]); const lo = Math.min(...a, ...b) - 10, hi = Math.max(...a, ...b) + 10; const pa = linePath(a, W, 260, { lo, hi, invert: 1 }), pbp = linePath(b, W, 260, { lo, hi, invert: 1 });
      return head('Running pace, run by run') + svg(W, 300, `<path d="${pbp.d}" fill="none" stroke="var(--dim)" stroke-width="5" stroke-dasharray="12 10"/><path d="${pa.d}" fill="none" stroke="var(--acc)" stroke-width="8"/>${pa.xs.map((x, i) => `<circle cx="${x}" cy="${pa.ys[i]}" r="10" fill="var(--acc)"/>${LBL(x, 296, i + 1, { anchor: 'middle' })}`).join('')}`) + `<div class="lab s"><span class="acc">●</span> ${h.event} &nbsp; <span class="dim">┅ ${h.ghost.event} (your PB race)</span></div>`; } },
  { name: 'Race timeline', g: 'hyrox', wide: 1, html: (d) => { const s = H(d).segs; let x = 0; const tot = s.reduce((a, q) => a + q.sec, 0); return head(`${T(H(d).total)}, start to finish`) + svg(W, 150, s.map(q => { const w = q.sec / tot * W, r = `<rect x="${x}" y="20" width="${Math.max(1, w - 3)}" height="70" fill="${q.isRun ? 'var(--acc)' : 'var(--ink)'}"/>${q.isRun ? '' : LBL(x + w / 2, 130, q.label.split(' ')[0].slice(0, 4).toUpperCase(), { anchor: 'middle', size: 18 })}`; x += w; return r; }).join('')); } },
  { name: 'Station grid', g: 'hyrox', wide: 1, html: (d) => `<div style="display:grid;grid-template-columns:1fr 1fr;gap:24px 40px">${H(d).segs.filter(s => !s.isRun).map((s, i) => `<div><div class="lab s acc">${i + 1} · ${s.label}</div><div class="row" style="gap:16px;align-items:baseline"><div class="disp" style="font-size:${sz(100)}">${T(s.sec)}</div>${s.vs == null ? '' : `<div class="lab s ${s.vs < 0 ? 'good' : 'badc'}">${DT(s.vs)}</div>`}</div></div>`).join('')}</div>` },
  { name: 'Best station', g: 'hyrox', html: (d) => { const st = H(d).segs.filter(s => !s.isRun), s = st.filter(x => x.vs != null).sort((a, b) => a.vs - b.vs)[0] || st[0], n = st.indexOf(s) + 1; return `<div class="lab k acc">Station ${n} of ${st.length}</div><div class="disp" style="font-size:${sz(150)}">${s.label}</div><div class="disp" style="font-size:${sz(230)}">${T(s.sec)}</div><div class="lab m">${s.vs == null ? '' : `<span class="${s.vs < 0 ? 'good' : 'badc'}">${DT(s.vs)}</span> vs PB`}${s.hr ? ` · ${s.hr} bpm` : ''}</div>`; } },
  { name: 'Best & worst leg', g: 'hyrox', wide: 1, html: (d) => { const s = H(d).segs.filter(x => x.vs != null); if (s.length < 2) throw new Error('no PBs to compare'); const b = s.reduce((a, x) => x.vs < a.vs ? x : a), w = s.reduce((a, x) => x.vs > a.vs ? x : a); return `<div class="row" style="gap:70px">${[[b, 'Best leg', 'good'], [w, 'Toughest', 'badc']].map(([x, l, c]) => `<div><div class="lab s acc">${l}</div><div class="disp" style="font-size:${sz(110)}">${x.label}</div><div class="lab m ${c}">${DT(x.vs)} vs PB</div></div>`).join('')}</div>`; } },
  { name: 'Run / stations / Roxzone', g: 'hyrox', html: (d) => { const h = H(d); return `<div class="row" style="align-items:center;gap:40px">${donut([{ v: h.runSeconds, c: 'var(--acc)' }, { v: h.stationSeconds, c: 'var(--ink)' }, { v: h.roxzoneSeconds, c: 'var(--bad)' }], 380, 64)}<div>${[['Running', h.runSeconds, 'acc'], ['Stations', h.stationSeconds, ''], ['Roxzone', h.roxzoneSeconds, 'badc']].map(([l, s, c]) => `<div class="lab s ${c}">${l}</div><div class="disp" style="font-size:${sz(90)};margin-bottom:10px">${T(s)}</div>`).join('')}</div></div>`; } },
  { name: 'Roxzone', g: 'hyrox', html: (d) => bigNum(T(H(d).roxzoneSeconds), `in the Roxzone · ${T(H(d).roxzoneSeconds / 8)} a transition`) },
  { name: 'vs PB, every leg', g: 'hyrox', wide: 1, html: (d) => { const s = H(d).segs; if (s.some(x => x.vs == null)) throw new Error('no PBs to compare'); const mx = Math.max(...s.map(x => Math.abs(x.vs))) || 1, mid = W / 2; return svg(W, s.length * 40 + 10, s.map((x, i) => { const w = Math.abs(x.vs) / mx * (mid - 150); return `<rect x="${x.vs < 0 ? mid - w : mid}" y="${i * 40}" width="${w}" height="28" fill="${x.vs < 0 ? 'var(--good)' : 'var(--bad)'}"/>${LBL(x.vs < 0 ? mid + 12 : mid - 12, i * 40 + 23, x.label.toUpperCase(), { anchor: x.vs < 0 ? 'start' : 'end', size: 22, fill: 'var(--ink)' })}`; }).join('') + `<line x1="${mid}" x2="${mid}" y1="0" y2="${s.length * 40}" stroke="var(--ink)" stroke-width="3"/>`) + `<div class="lab s" style="margin-top:10px"><span class="good">■ faster</span> &nbsp; <span class="badc">■ slower</span> than your PB</div>`; } },
  { name: 'Heart rate per leg', g: 'hyrox', wide: 1, html: (d) => { const s = H(d).segs; if (!s.every(x => x.hr)) throw new Error('no heart rate'); const bw = W / s.length; return head('Heart rate, leg by leg') + svg(W, 300, s.map((x, i) => { const h = Math.max(4, (x.hr - 110) / 70 * 260); return `<rect x="${i * bw}" y="${270 - h}" width="${bw - 8}" height="${h}" fill="${x.isRun ? 'var(--acc)' : 'var(--ink)'}"/>`; }).join('') + LBL(0, 298, s[0].label.toUpperCase()) + LBL(W, 298, s[s.length - 1].label.toUpperCase(), { anchor: 'end' })); } },
  { name: 'Race history', g: 'hyrox', wide: 1, html: (d) => { const rs = H(d).history; if (rs.length < 2) throw new Error('first race'); const mn = Math.min(...rs.map(r => r.total)), mx = Math.max(...rs.map(r => r.total));
      return head(`${rs.length} races · ${H(d).division}`) + rs.slice(-6).map(r => `<div class="br" style="grid-template-columns:300px 1fr 170px;margin-bottom:12px"><div class="lab ${r.me ? 'acc' : ''}">${r.event}</div><div class="track" style="height:40px"><i style="width:${40 + (r.total - mn) / ((mx - mn) || 1) * 60}%;background:${r.total === mn ? 'var(--good)' : r.me ? 'var(--acc)' : 'var(--st)'}"></i></div><div class="disp" style="font-size:${sz(64)};text-align:right">${T(r.total)}</div></div>`).join(''); } },
  { name: 'Slower race, faster running', g: 'hyrox', wide: 1, html: (d) => { const h = H(d); if (!(h.pbTotal && h.total > h.pbTotal && h.paceBest && h.paces.overall < h.paceBest)) throw new Error('not that story'); return `<div class="lab k acc">${h.event}, in two lines</div><div class="row" style="justify-content:space-between;margin-top:10px"><div class="lab m">Race time</div><div class="disp" style="font-size:${sz(110)}">${T(h.total)} <span class="lab s badc">${DT(h.total - h.pbTotal)}</span></div></div><div class="row" style="justify-content:space-between"><div class="lab m">Running pace</div><div class="disp" style="font-size:${sz(110)}">${paceOf(h.paces.overall)}/km <span class="lab s good">★ PB</span></div></div>`; } },
  { name: 'Receipt', g: 'hyrox', tall: 1, html: (d) => { const h = H(d); return `<div class="receipt" style="transform:rotate(-2deg)"><div style="text-align:center;font-weight:700">HYROX ${h.event.toUpperCase()}</div><div style="text-align:center">${day(d.date).toUpperCase()}</div><div style="text-align:center">${h.division.toUpperCase()}</div><hr>${h.segs.map(s => `<div class="rl"><span>${s.label.toUpperCase()} ${'.'.repeat(30)}</span><span>${T(s.sec)}</span></div>`).join('')}<div class="rl"><span>ROXZONE ${'.'.repeat(30)}</span><span>${T(h.roxzoneSeconds)}</span></div><hr><div class="rl" style="font-size:40px;font-weight:700"><span>TOTAL</span><span>${T(h.total)}</span></div>${h.overallRank ? `<div class="rl"><span>RANK</span><span>#${h.overallRank}</span></div>` : ''}<hr><div style="text-align:center">THANK YOU FOR RACING</div><div style="height:70px;margin-top:12px;background:repeating-linear-gradient(90deg,#1b1b1b 0 4px,transparent 4px 7px,#1b1b1b 7px 9px,transparent 9px 14px)"></div></div>`; } },
]);

add('classes', [
  { name: 'Sweat', g: 'sweat', html: (d) => bigNum(`${d.hdrop.totalFluidLossL}<small>L</small>`, `sweated${d.hdrop.sweatRateLPerHr ? ' · ' + d.hdrop.sweatRateLPerHr + ' L/h' : ''}`, 240) },
  { name: 'Sweat, in bottles', g: 'sweat', wide: 1, html: (d) => { const n = d.hdrop.totalFluidLossL / .5, bottle = (x, f) => `<g transform="translate(${x},0)"><rect x="30" y="0" width="40" height="30" rx="6" fill="var(--ink)"/><rect x="10" y="30" width="80" height="200" rx="22" fill="none" stroke="var(--ink)" stroke-width="8"/><rect x="18" y="${38 + 184 * (1 - f)}" width="64" height="${184 * f}" rx="14" fill="#6CB6FF"/></g>`;
      if (n > 7) throw new Error('too many'); return `<div class="disp" style="font-size:${sz(150)}">${d.hdrop.totalFluidLossL} L of sweat</div><div class="lab m acc" style="margin:6px 0 18px">≈ ${n.toFixed(1)} bottles</div>` + svg(W, 240, [...Array(Math.ceil(n))].map((_, i) => bottle(i * 120, Math.min(1, n - i))).join('')); } },
  { name: 'Sweat curve', g: 'sweat', wide: 1, html: (d) => { if (d.sweat.length < 3) throw new Error('short'); return head(`Fluid lost · ${d.hdrop.totalFluidLossL} L in ${Math.round(d.dur / 60)} min`) + lineChart(d.sweat.map(x => x[1]), { h: 220, area: 1, color: '#6CB6FF' }); } },
  { name: 'Salt lost', g: 'sweat', html: (d) => bigNum(`${N(d.hdrop.totalSodiumMg)}<small>mg</small>`, 'sodium lost') },
  { name: 'Class summary', g: 'any', wide: 1, html: (d) => { if (d.dist) throw new Error('distance'); return `<div class="lab k acc">${d.kick}${d.loc ? ' · ' + d.loc : ''}</div><div class="disp" style="font-size:${sz(130)}">${[T(d.dur), d.hr ? d.hr + ' bpm' : '', d.kcal ? d.kcal + ' kcal' : ''].filter(Boolean).join(' · ')}</div>`; } },
]);

add('roundups', [
  { name: 'Totals', g: 'roundup', wide: 1, html: (M) => `<div class="lab k acc">${M.title}</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:10px">${[[M.totalActivities, 'sessions'], [Math.round(M.totalDurationSeconds / 3600) + 'h', 'moving'], [Math.round((M.totalDistanceMeters || 0) / 1000) + ' km', 'covered']].map(([n, l]) => `<div><div class="disp" style="font-size:${sz(130)}">${n}</div><div class="lab s dim">${l}</div></div>`).join('')}</div>` },
  { name: 'Sport donut', g: 'roundup', html: (M) => { const b = M.activityTypeBreakdowns.slice().sort((a, c) => c.activityCount - a.activityCount).slice(0, 5); const cols = ['var(--acc)', 'var(--ink)', 'var(--bad)', 'var(--good)', '#6CB6FF']; return `<div class="row" style="align-items:center;gap:36px">${donut(b.map((x, i) => ({ v: x.activityCount, c: cols[i] })), 340, 60)}<div>${b.map((x, i) => `<div class="lab s" style="margin-bottom:6px"><span style="color:${cols[i]}">■</span> ${x.activityType.replace('ACTIVITY_TYPE_', '').replace(/_/g, ' ')} ${x.activityCount}</div>`).join('')}</div></div>`; } },
  { name: 'Calendar', g: 'roundup', html: (M) => { if (M.period === 'year') throw new Error('a year'); const first = new Date(M.periodStart).getDay() || 7, cells = [...Array(first - 1).fill(null), ...M.dayEntries]; return svg(7 * 96, Math.ceil(cells.length / 7) * 96, cells.map((d, i) => d ? `<rect x="${i % 7 * 96}" y="${Math.floor(i / 7) * 96}" width="84" height="84" rx="10" fill="${d.activityCount ? (d.effortLevel >= 4 ? 'var(--bad)' : d.effortLevel === 3 ? 'var(--acc)' : 'var(--good)') : 'var(--track)'}"/>` : '').join('')); } },
  { name: 'Callouts', g: 'roundup', wide: 1, html: (M) => M.calloutActivities.slice(0, 3).map(c => `<div class="row" style="justify-content:space-between;margin-bottom:12px"><div><div class="lab s acc">${c.kind}</div><div class="lab m">${c.title}</div></div><div class="disp" style="font-size:${sz(110)}">${c.statValue}</div></div>`).join('') },
  { name: 'Effort mix', g: 'roundup', wide: 1, html: (M) => { const lv = (n) => M.dayEntries.filter(d => d.activityCount && d.effortLevel === n).length, e = [['Easy days', lv(2), 'var(--good)'], ['Moderate', lv(3), 'var(--acc)'], ['Hard', lv(4), 'var(--bad)']], t = e.reduce((a, x) => a + x[1], 0); if (!t) throw new Error('no effort'); return head('How hard') + `<div style="display:flex;height:70px">${e.map(x => `<div style="width:${x[1] / t * 100}%;background:${x[2]}"></div>`).join('')}</div><div class="row" style="gap:30px;margin-top:14px">${e.map(x => `<div class="lab s"><span style="color:${x[2]}">■</span> ${x[0]} ${x[1]}</div>`).join('')}</div>`; } },
  { name: 'Muscles of the period', g: 'roundup', wide: 1, html: (M) => { const m = M.muscles.slice(0, 8), mx = m[0].count; return m.map(x => `<div class="br" style="grid-template-columns:240px 1fr 60px;margin-bottom:10px"><div class="lab">${x.name}</div><div class="track"><i style="width:${x.count / mx * 100}%;background:var(--acc)"></i></div><div class="lab">${x.count}</div></div>`).join(''); } },
  { name: 'Places', g: 'roundup', html: (M) => M.places.slice(0, 5).map(p => `<div class="row" style="gap:20px;align-items:baseline"><div class="disp" style="font-size:${sz(90)};width:120px">${p.activityCount}×</div><div class="lab m">${p.name}</div></div>`).join('') },
  { name: 'Records of the period', g: 'roundup', html: (M) => { const r = M.prsAchieved.filter(p => typeof p.previousValue === 'number' && /heaviest|fastest/.test(p.recordType)).slice(0, 6); if (!r.length) throw new Error('none'); return r.map(p => `<div class="lab m" style="margin-bottom:8px">★ ${p.recordType.replace(/_heaviest_weight/, '').replace(/_/g, ' ').replace(/ - /, ' ')} ${p.value} ${p.unit} <span class="good">(+${Math.round((p.value - p.previousValue) * 10) / 10})</span></div>`).join(''); } },
  { name: 'Weather extremes', g: 'roundup', html: (M) => `<div class="row">${[[`${Math.round(M.weather.coldestTempC)}°`, 'coldest'], [`${Math.round(M.weather.hottestTempC)}°`, 'warmest'], [M.weather.rainCount, 'in the rain']].map(([n, l]) => `<div>${bigNum(n, l, 150)}</div>`).join('')}</div>` },
]);

// ---------- availability and rendering ----------
const BAD = /undefined|NaN|Infinity|\bnull\b|\[object/;
/** Does this piece have what it needs on this data? Gate first, then a dry render. */
function available(p, d) {
  if (!GATES[p.g] || !GATES[p.g](d)) return false;
  try { const h = p.html(d); return typeof h === 'string' && h.length > 0 && !BAD.test(h.replace(/<[^>]*>/g, ' ')) && !BAD.test(h.match(/(?:width|height|x|y|cx|cy|r|d)="[^"]*"/g)?.join(' ') || ''); } catch (e) { return false; }
}
function vars(s) {
  const f = FONTS.find(x => x.id === s.font) || FONTS[0], fc = s.tone === 'light' ? '10,8,7' : '255,255,255';
  return `--df:${f.df};--dw:${f.dw};--ds:${f.ds};--dt:${f.dt};--dl:${f.dl};--lf:${f.lf};--lw:${f.lw};--ll:${f.ll};--k:${f.k};--fc:${fc};--fa:${s.str / 100};`;
}
function pieceHtml(p, d, s) {
  let inner; try { inner = p.html(d); } catch (e) { inner = ''; }
  return `<div class="p ${p.wide ? 'wide' : ''} ${s.fade === 'none' ? '' : 'f-' + s.fade}">${inner}</div>`;
}
/** Labels that must stay inside their shape: SVG text with data-fitw, HTML lines with .fitw. Run after every render and before every export. */
function fitText(root = document) {
  root.querySelectorAll('text[data-fitw]').forEach(t => {
    t.removeAttribute('textLength'); t.removeAttribute('lengthAdjust');
    if (t.dataset.fs == null) t.dataset.fs = t.getAttribute('font-size'); t.setAttribute('font-size', t.dataset.fs);
    const max = +t.dataset.fitw, w = t.getComputedTextLength();
    if (w > max) { t.setAttribute('font-size', (+t.dataset.fs * Math.max(max / w, .72)).toFixed(1)); if (t.getComputedTextLength() > max) { t.setAttribute('textLength', max); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); } }
  });
  root.querySelectorAll('.fitw').forEach(el => {
    el.style.whiteSpace = 'nowrap'; if (el.dataset.fs == null) el.dataset.fs = el.style.fontSize; el.style.fontSize = el.dataset.fs;
    const box = el.parentElement.clientWidth; let i = 0;
    while (el.scrollWidth > box && i++ < 20) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * .92) + 'px';
  });
}
/** Scale every 1080-wide stage to its frame, then fit the labels. */
function fit(root = document) { root.querySelectorAll('.frame').forEach(fr => { fr.firstElementChild.style.transform = `scale(${fr.clientWidth / 1080})`; }); fitText(root); }

window.OV = { FONTS, FAMILIES, PIECES: P, GATES, available, vars, pieceHtml, fit, fitText };
})();
