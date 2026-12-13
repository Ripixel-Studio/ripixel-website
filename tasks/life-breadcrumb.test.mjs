// Run with `npm test`. Every /life sub-page crumb must link back to /life.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...a) => path.join(REPO, 'personal', ...a);
const CRUMB = /<nav class="thought-breadcrumb"[^>]*>([\s\S]*?)<\/nav>/;
const LINK = /<a\s+href="\/life">\s*life\s*<\/a>/;

const sources = [
  // studio-render is the overlay renderer other apps load in a hidden iframe: no page to navigate from
  ...fs.readdirSync(P('pages', 'life')).filter((f) => f.endsWith('.html') && f !== 'studio-render.html').map((f) => P('pages', 'life', f)),
  P('partials', 'life-section-head.html'),
  P('templates', 'roundup.html'),
  P('templates', 'activity.html'),
  P('templates', 'event.html'),
];

test('every life sub-page source links its crumb to /life', () => {
  for (const f of sources) {
    const html = fs.readFileSync(f, 'utf8');
    if (html.includes('{{> life-section-head')) continue; // covered by the partial
    const crumb = html.match(CRUMB)?.[1] ?? html.match(/<nav class="act-crumb"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(crumb, `${path.basename(f)} has a breadcrumb`);
    // an activity or an event page goes back to the fitness page it belongs to, not the /life hub
    const home = /templates[\\/](activity|event)\.html$/.test(f) ? '/life/fitness' : '/life';
    assert.match(crumb, new RegExp(`<a [^>]*href="${home}"`), `${path.basename(f)} crumb links to ${home}`);
  }
});

test('fitness sub-pages name fitness in their trail and their foot', () => {
  for (const f of [P('templates', 'roundup.html'), P('templates', 'sessions.html'), P('pages', 'life', 'roundups.html')]) {
    const html = fs.readFileSync(f, 'utf8');
    assert.match(html.match(CRUMB)?.[1] ?? '', /<a href="\/life\/fitness">fitness<\/a>/, `${path.basename(f)} crumb has fitness`);
    assert.doesNotMatch(html, /roundup-foot__back" href="\/life"/, `${path.basename(f)} foot goes back to fitness`);
  }
  assert.doesNotMatch(fs.readFileSync(P('partials', 'rl-foot.html'), 'utf8'), /href="\/life">/);
});

test('the masthead section label is a link to its section', () => {
  const html = fs.readFileSync(P('partials', 'masthead.html'), 'utf8');
  assert.match(html, /<a class="masthead__page-label" href=/);
  assert.ok(html.includes('/{{page}}'), 'it links to /<section>');
});

test('crumb link is styled as a link with a focus state', () => {
  const css = fs.readFileSync(P('assets', 'styles', 'main', 'styles.css'), 'utf8');
  assert.match(css, /\.thought-breadcrumb a:focus-visible/);
  assert.match(css, /\.thought-breadcrumb a\s*\{[^}]*border-bottom/);
});

test('built life sub-pages link their crumb to /life (when built)', (t) => {
  const dir = path.join(REPO, 'public', 'personal', 'life');
  if (!fs.existsSync(dir)) return t.skip('site not built');
  const pages = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isFile() && e.name.endsWith('.html') && e.name !== 'index.html') pages.push(path.join(dir, e.name));
    if (e.isDirectory()) {
      const idx = path.join(dir, e.name, 'index.html');
      if (fs.existsSync(idx)) pages.push(idx);
    }
  }
  assert.ok(pages.length >= 8, `found ${pages.length} built sub-pages`);
  for (const f of pages) {
    const crumb = fs.readFileSync(f, 'utf8').match(CRUMB)?.[1];
    if (!crumb) continue;
    assert.match(crumb, LINK, `${path.relative(dir, f)} crumb links to /life`);
  }
});

test('the crumb sits above the hero title, which overlaps it (its links stay clickable)', () => {
  const css = fs.readFileSync(P('assets', 'styles', 'main', 'styles.css'), 'utf8');
  const rule = css.match(/\.thought-breadcrumb\s*\{([^}]*)\}/)?.[1] ?? '';
  assert.match(rule, /position:\s*relative/);
  assert.match(rule, /z-index:\s*[1-9]/);
});
