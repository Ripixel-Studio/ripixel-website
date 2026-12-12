// /life/studio — pick an activity, pick overlay pieces, style them, download transparent PNGs.
// The pieces come from pieces.js (window.OV); each activity's data from /life/studio-data/.
// docs/superpowers/specs/2026-12-12-overlay-studio-design.md
(function () {
  const { FONTS, FAMILIES, PIECES, available, vars, pieceHtml, fit, fitText } = window.OV;
  const DATA = '/life/studio-data/';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const S = { index: [], d: null, fam: 'all', focus: null, sel: new Set(), mine: null, filter: 'all', q: '' };
  const form = $('style');
  const cache = new Map();

  $('fonts').innerHTML = FONTS.map((f, i) => `<label><input type="radio" name="font" value="${f.id}" ${i ? '' : 'checked'}><span style="font-family:${f.df};font-weight:${f.dw};font-style:${f.ds}">${f.name}</span></label>`).join('');
  const st = () => { const g = (n) => form.querySelector(`[name=${n}]:checked`)?.value; return { font: g('font'), tone: g('tone'), fade: g('fade'), str: +form.querySelector('[name=str]').value, bg: g('bg') }; };
  const dateOf = (iso) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const avail = () => S.d ? PIECES.filter((p) => available(p, S.d)) : [];
  const shown = () => avail().filter((p) => S.fam === 'all' || p.fam === S.fam);
  const H = (p) => (p.tall ? 1920 : 1350);

  function stage(p, s, h, cls = '') {
    const photo = s.bg === 'photo' ? S.d.photo : s.bg === 'mine' ? (S.mine || S.d.photo) : null;
    return `<div class="frame ${cls}" style="aspect-ratio:1080/${h}"><div class="stage t-${s.tone}" style="height:${h}px;${vars(s)}"><div class="ph ${photo ? '' : 'none'}" style="${photo ? `background-image:url('${esc(photo)}')` : ''}"></div><div class="slot">${pieceHtml(p, S.d, s)}</div></div></div>`;
  }

  // ---------- the activity picker ----------
  const FILTERS = { all: () => true, races: (r) => r.race || r.type === 'hyrox', pbs: (r) => r.pb, week: (r) => Date.now() - Date.parse(r.date) < 8 * 864e5, roundups: (r) => r.type === 'roundup' };
  function renderList() {
    const q = S.q.trim().toLowerCase();
    const rows = S.index.filter((r) => FILTERS[S.filter](r) && (!q || `${r.title} ${r.kick}`.toLowerCase().includes(q))).slice(0, 120);
    $('alist').innerHTML = rows.map((r) => `<button type="button" data-id="${esc(r.id)}">${r.photo ? `<img src="${esc(r.photo)}" alt="" loading="lazy">` : '<span class="noimg"></span>'}<span><span class="t">${esc(r.title)}${r.race || r.type === 'hyrox' ? '<span class="badge race">Race</span>' : ''}${r.pb ? '<span class="badge pb">PB</span>' : ''}</span><span class="meta">${dateOf(r.date)} · ${esc(r.kick)}</span></span></button>`).join('') || '<p class="hint">Nothing matches.</p>';
    document.querySelectorAll('#filters button').forEach((b) => b.classList.toggle('on', b.dataset.f === S.filter));
  }
  async function load(id) {
    const [k, key] = String(id).split(':');
    if (!/^[ar]$/.test(k) || !/^[a-z0-9][a-z0-9-]*$/.test(key || '')) throw new Error('bad id');
    if (!cache.has(id)) {
      const res = await fetch(`${DATA}${k}/${key}.json`);
      if (!res.ok) throw new Error(`${res.status}`);
      cache.set(id, await res.json());
    }
    return cache.get(id);
  }
  async function choose(id) {
    try { S.d = await load(id); } catch (e) { toast('Couldn’t load that one'); return; }
    S.sel.clear(); S.focus = null; S.fam = 'all';
    const u = new URL(location.href); u.searchParams.set('a', S.d.id); history.replaceState(null, '', u);
    $('sheet').hidden = true;
    renderAll();
  }

  // ---------- panels ----------
  function renderAct() {
    const d = S.d; $('actImg').src = d.photo || ''; $('actImg').hidden = !d.photo;
    $('actName').textContent = d.title; $('actDate').textContent = dateOf(d.date);
    $('back').href = d.url || '/life/fitness';
  }
  function renderFams() {
    const a = avail();
    $('fams').innerHTML = [['all', 'All', a.length], ...FAMILIES.map((f) => [f.id, f.name, a.filter((p) => p.fam === f.id).length]).filter((x) => x[2])]
      .map(([id, n, c]) => `<button type="button" data-f="${id}" class="${S.fam === id ? 'on' : ''}">${n}<small>${c}</small></button>`).join('');
  }
  function renderGrid() {
    const s = st();
    $('grid').innerHTML = shown().map((p) => `<div class="card ${S.sel.has(p.id) ? 'sel' : ''} ${S.focus === p.id ? 'focus' : ''}" data-id="${p.id}"><button type="button" class="tick" data-tick="1" aria-label="${S.sel.has(p.id) ? 'Remove' : 'Add'} ${esc(p.name)}">${S.sel.has(p.id) ? '✓' : '+'}</button>${stage(p, s, H(p))}<div class="name">${esc(p.name)}</div></div>`).join('');
    fit($('grid'));
  }
  function renderPreview() {
    const s = st(), a = avail();
    if (!a.length) { $('pv').innerHTML = ''; return; }
    if (!a.find((p) => p.id === S.focus)) S.focus = a[0].id;
    const p = PIECES.find((x) => x.id === S.focus);
    $('pv').innerHTML = stage(p, s, 1920); $('pvName').textContent = p.name;
    $('pvToggle').textContent = S.sel.has(p.id) ? '✓ Added' : '+ Add'; $('pvToggle').classList.toggle('hi', S.sel.has(p.id));
    fit($('pv'));
  }
  function renderTray() {
    const s = st(), sel = PIECES.filter((p) => S.sel.has(p.id));
    $('thumbs').innerHTML = sel.map((p) => stage(p, { ...s, bg: 'none' }, H(p))).join('');
    fit($('thumbs'));
    $('count').textContent = sel.length ? `${sel.length} picked` : 'Nothing picked';
    $('dl').disabled = !sel.length; $('dl').textContent = sel.length > 1 ? `Download ${sel.length} PNGs` : 'Download PNG';
  }
  const renderStyled = () => { renderGrid(); renderPreview(); renderTray(); };
  const renderAll = () => { renderAct(); renderFams(); renderStyled(); };
  function toast(t) { const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 3200); }

  // ---------- events ----------
  form.addEventListener('input', (e) => { if (e.target.name === 'bg' && e.target.value === 'mine' && !S.mine) $('mine').click(); renderStyled(); });
  $('mine').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) { if (S.mine) URL.revokeObjectURL(S.mine); S.mine = URL.createObjectURL(f); renderGrid(); renderPreview(); } });
  $('grid').addEventListener('click', (e) => {
    const c = e.target.closest('.card'); if (!c) return; const id = c.dataset.id, tick = !!e.target.closest('[data-tick]');
    if (tick) { S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id); } else S.focus = id;
    renderStyled();
    if (!tick && innerWidth <= 900) scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('fams').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; S.fam = b.dataset.f; renderFams(); renderGrid(); });
  $('pvToggle').addEventListener('click', () => { S.sel.has(S.focus) ? S.sel.delete(S.focus) : S.sel.add(S.focus); renderStyled(); });
  const step = (n) => { const a = shown(), i = a.findIndex((p) => p.id === S.focus); if (!a.length) return; S.focus = a[(i + n + a.length) % a.length].id; renderGrid(); renderPreview(); };
  $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
  addEventListener('keydown', (e) => {
    if (!$('sheet').hidden || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1);
    if (e.key === ' ' && e.target === document.body) { e.preventDefault(); $('pvToggle').click(); }
  });
  $('actBtn').onclick = () => { $('sheet').hidden = false; renderList(); $('q').focus(); };
  $('sheet').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) choose(b.dataset.id); else if (e.target.id === 'sheet') $('sheet').hidden = true; });
  $('filters').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) { S.filter = b.dataset.f; renderList(); } });
  $('q').addEventListener('input', (e) => { S.q = e.target.value; renderList(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('sheet').hidden = true; form.classList.remove('open'); } });
  $('styleBtn').onclick = () => form.classList.toggle('open');
  // Surprise me: one random look and one random piece in the preview. Never touches the picks.
  $('surprise').onclick = () => {
    const pick = (n) => { const o = form.querySelectorAll(`[name=${n}]`); o[Math.floor(Math.random() * o.length)].checked = true; };
    pick('font'); pick('tone'); const f = form.querySelectorAll('[name=fade]'); f[1 + Math.floor(Math.random() * 2)].checked = true;
    form.querySelector('[name=str]').value = 40 + Math.floor(Math.random() * 45);
    const a = avail().filter((p) => p.id !== S.focus); if (a.length) S.focus = a[Math.floor(Math.random() * a.length)].id;
    renderStyled();
  };

  // Download: each picked piece alone, 1080 wide, transparent, fade baked in, one PNG each.
  const fileName = (p, s) => `${String(S.d.date).slice(0, 10)}-${(S.d.slug || S.d.key)}-${p.id}-${s.font}-${s.tone}.png`;
  $('dl').onclick = async () => {
    const s = { ...st(), bg: 'none' }, sel = PIECES.filter((p) => S.sel.has(p.id)), off = $('off');
    $('dl').disabled = true; let ok = 0;
    await document.fonts.ready;
    for (const p of sel) {
      off.innerHTML = `<div class="stage t-${s.tone}" style="position:relative;transform:none;height:auto;width:1080px;box-sizing:border-box;padding:200px 80px;${vars(s)}">${pieceHtml(p, S.d, s)}</div>`;
      const node = off.firstElementChild; fitText(off);
      try {
        const url = await window.htmlToImage.toPng(node, { pixelRatio: 1, cacheBust: true });
        const a = document.createElement('a'); a.href = url; a.download = fileName(p, s); document.body.appendChild(a); a.click(); a.remove(); ok++;
        await new Promise((r) => setTimeout(r, 400));
      } catch (e) { console.error(e); }
    }
    off.innerHTML = ''; $('dl').disabled = false;
    toast(ok === sel.length ? `Saved ${ok} PNG${ok > 1 ? 's' : ''}` : `Saved ${ok} of ${sel.length}: some pieces failed to draw`);
  };
  addEventListener('resize', () => fit());

  // ---------- start ----------
  (async () => {
    try {
      const res = await fetch(`${DATA}index.json`);
      S.index = (await res.json()).items || [];
    } catch (e) { $('app').innerHTML = '<p class="hint" style="padding:24px">The studio data didn’t load.</p>'; return; }
    const want = new URLSearchParams(location.search).get('a');
    await document.fonts.ready;
    const first = S.index.find((r) => r.type !== 'roundup')?.id;
    await choose(want || first);
    if (!S.d && first) await choose(first);
  })();
})();
