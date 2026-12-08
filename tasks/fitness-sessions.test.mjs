// @ts-check
// Run with `npm test` (node:test, no extra dependencies).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadFitnessData } from './fitness-fetch.mjs';
import { buildSessionPages, fitnessSessionsViewTask, sessionsOutPath, PAGE_SIZE } from './fitness-sessions.mjs';
import { lifePageTasks } from './life-pages.mjs';
import { runSkierTasks } from './skier-test-runner.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** n sessions, a day apart, newest first by date, alternating run / pilates. */
function many(n) {
  return Array.from({ length: n }, (_, i) => {
    const t = new Date(Date.UTC(2026, 9, 31, 8) - i * 864e5);
    const run = i % 2 === 0;
    return {
      slug: `s-${i}`, title: run ? `Run ${i}` : `Pilates ${i}`, activityType: run ? 'ACTIVITY_TYPE_RUN' : 'ACTIVITY_TYPE_PILATES',
      startTime: t.toISOString(), distanceMeters: run ? 5000 : 0, durationSeconds: 1800, photoUrls: i === 0 ? ['https://x.test/0.jpg'] : [],
    };
  });
}

describe('/life/sessions', () => {
  test('pages: all + one set per family, newest first, PAGE_SIZE at a time, linked both ways', () => {
    const pages = buildSessionPages({ activities: many(PAGE_SIZE * 2 + 5) });
    const all = pages.filter((p) => p.fitnessSessions.filter === 'all');
    assert.equal(all.length, 3);
    assert.deepEqual(all.map((p) => p.fitnessSessions.href), ['/life/sessions', '/life/sessions/2', '/life/sessions/3']);
    assert.equal(all[0].fitnessSessions.nextHref, '/life/sessions/2');
    assert.equal(all[0].fitnessSessions.prevHref, null);
    assert.equal(all[2].fitnessSessions.nextHref, null);
    assert.equal(all[1].fitnessSessions.prevHref, '/life/sessions');
    assert.equal(all[0].fitnessSessions.months[0].items[0].slug, 's-0');
    const shown = all.flatMap((p) => p.fitnessSessions.months.flatMap((m) => m.items));
    assert.equal(shown.length, PAGE_SIZE * 2 + 5, 'every session on exactly one page');
    const runs = pages.filter((p) => p.fitnessSessions.filter === 'run');
    assert.equal(runs[0].fitnessSessions.href, '/life/sessions/run');
    assert.ok(runs.flatMap((p) => p.fitnessSessions.months.flatMap((m) => m.items)).every((c) => c.typeKey === 'run'));
    assert.deepEqual(all[0].fitnessSessions.filters.map((f) => [f.key, f.href, f.current]), [
      ['all', '/life/sessions', true], ['run', '/life/sessions/run', false], ['pilates', '/life/sessions/pilates', false],
    ]);
  });

  test('Race: one chip after the tags, every race whatever its tag, no race chip when there are none', () => {
    const acts = many(10).map((a, i) => ({ ...a, tag: i % 2 === 0 ? 'run' : 'pilates', isRace: i === 0 || i === 3 }));
    const pages = buildSessionPages({ activities: acts });
    const race = pages.filter((p) => p.fitnessSessions.filter === 'race');
    assert.equal(race.length, 1);
    const s = race[0].fitnessSessions;
    assert.equal(s.href, '/life/sessions/race');
    assert.equal(s.shownLabel, '2 races');
    assert.deepEqual(s.months.flatMap((m) => m.items).map((c) => c.slug), ['s-0', 's-3']);
    assert.deepEqual(s.filters.map((f) => [f.key, f.count, f.current]).at(-1), ['race', 2, true]);
    assert.equal(s.filters.at(-1).typeClass, 'ss-filter--race');
    assert.equal(s.filters.at(-1).href, '/life/sessions', 'Race on: the chip turns it off');
    assert.equal(sessionsOutPath(s.href), 'life/sessions/race.html');
    const none = buildSessionPages({ activities: many(4) });
    assert.ok(!none.some((p) => p.fitnessSessions.race));
    assert.ok(!none[0].fitnessSessions.filters.some((f) => f.key === 'race'));
  });

  test('Race x type: a type, races, a type\'s races and everything are each a page; chips carry the other half', () => {
    // runs at 0,2,4,6,8 (races 0 and 4); pilates at 1,3,5,7,9 (none races); a ride at 10 that is a race
    const acts = [...many(10).map((a, i) => ({ ...a, tag: i % 2 === 0 ? 'run' : 'pilates', isRace: i === 0 || i === 4 })),
      { ...many(11)[10], slug: 'ride', tag: 'ride', isRace: true }];
    const pages = buildSessionPages({ activities: acts });
    const at = (href) => pages.find((p) => p.fitnessSessions.href === href)?.fitnessSessions;
    const slugs = (s) => s.months.flatMap((m) => m.items).map((c) => c.slug);

    const runRace = at('/life/sessions/run/race');
    assert.ok(runRace, 'a run-races page');
    assert.deepEqual(slugs(runRace), ['s-0', 's-4']);
    assert.equal(runRace.shownLabel, '2 run races');
    assert.equal(runRace.filterLabel, 'Run race');
    assert.equal(sessionsOutPath(runRace.href), 'life/sessions/run/race.html');
    assert.equal(at('/life/sessions/ride/race').months.flatMap((m) => m.items).length, 1);
    assert.ok(!at('/life/sessions/pilates/race'), 'no page for a type with no races');

    // On run races: type chips stay on races; pilates has none, so it is not a link; Race turns off to runs.
    const chips = Object.fromEntries(runRace.filters.map((f) => [f.key, f]));
    assert.deepEqual([chips.all.href, chips.all.count, chips.all.current], ['/life/sessions/race', 3, false]);
    assert.deepEqual([chips.run.href, chips.run.count, chips.run.current], ['/life/sessions/run/race', 2, true]);
    assert.deepEqual([chips.pilates.href, chips.pilates.count], [null, 0]);
    assert.deepEqual([chips.race.href, chips.race.count, chips.race.current], ['/life/sessions/run', 2, true]);

    // On runs: Race turns on to run races; type chips stay off races.
    const run = at('/life/sessions/run');
    const rc = Object.fromEntries(run.filters.map((f) => [f.key, f]));
    assert.deepEqual([rc.race.href, rc.race.count, rc.race.current], ['/life/sessions/run/race', 2, false]);
    assert.equal(rc.pilates.href, '/life/sessions/pilates');
    assert.equal(rc.run.count, 5);
    // On pilates: no races to turn on.
    const pil = at('/life/sessions/pilates').filters.find((f) => f.key === 'race');
    assert.deepEqual([pil.href, pil.count], [null, 0]);
  });

  test('Hybrid: a legacy hyrox tag files under /life/sessions/hybrid, and no hyrox page is built', () => {
    const acts = many(4).map((a, i) => ({ ...a, tag: i === 0 ? 'hyrox' : i === 1 ? 'hybrid' : 'run', isRace: false }));
    const pages = buildSessionPages({ activities: acts });
    const hybrid = pages.filter((p) => p.fitnessSessions.filter === 'hybrid');
    assert.equal(hybrid.length, 1);
    assert.equal(hybrid[0].fitnessSessions.href, '/life/sessions/hybrid');
    assert.deepEqual(hybrid[0].fitnessSessions.months.flatMap((m) => m.items).map((c) => c.slug), ['s-0', 's-1']);
    assert.ok(!pages.some((p) => p.fitnessSessions.filter === 'hyrox'));
    const chip = hybrid[0].fitnessSessions.filters.find((f) => f.key === 'hybrid');
    assert.equal(chip.label, 'Hybrid');
  });

  test('a month split across pages carries its full count and its key, so the pages stitch together', () => {
    const pages = buildSessionPages({ activities: many(PAGE_SIZE + 10) });
    const [p1, p2] = pages.filter((p) => p.fitnessSessions.filter === 'all');
    const lastOf1 = p1.fitnessSessions.months.at(-1);
    const firstOf2 = p2.fitnessSessions.months[0];
    if (lastOf1.key === firstOf2.key) assert.equal(lastOf1.countLabel, firstOf2.countLabel);
    const oct = p1.fitnessSessions.months[0];
    assert.equal(oct.key, '2026-10');
    assert.match(oct.countLabel, /^31 sessions/);
    assert.ok(oct.stack.length === 2, 'a month shows its type mix');
  });

  test('sessionsOutPath maps the hrefs onto files', () => {
    assert.equal(sessionsOutPath('/life/sessions'), 'life/sessions.html');
    assert.equal(sessionsOutPath('/life/sessions/2'), 'life/sessions/2.html');
    assert.equal(sessionsOutPath('/life/sessions/run/3'), 'life/sessions/run/3.html');
    assert.equal(sessionsOutPath('/life/sessions/run/race/2'), 'life/sessions/run/race/2.html');
    assert.throws(() => sessionsOutPath('/life/../x'));
  });

  test('cards: photo or route or ink placeholder, key stat, and a highlight stamp from the moments', () => {
    const acts = many(3);
    const pages = buildSessionPages({ activities: acts }, [], { past: [{ calendar: 'events', title: 'Halloween 5k', start: acts[0].startTime, kind: 'race' }] });
    const card = pages[0].fitnessSessions.months[0].items[0];
    assert.equal(card.photo, 'https://x.test/0.jpg');
    assert.equal(card.mark, '5K');
    assert.equal(card.feature, true, 'a highlighted session gets the big card');
    assert.equal(card.keyStat.value, '5');
  });

  test('Skier renders the first page, a later page and a family page, with the scroll-loader and the no-JS pager', async () => {
    const d = await loadFitnessData({ source: 'fixtures', fixturesDir: path.join(REPO, 'fixtures', 'fitness') });
    const out = await fs.mkdtemp(path.join(os.tmpdir(), 'sessions-'));
    try {
      const tasks = lifePageTasks({ outDir: out, siteUrl: 'https://james.ripixel.co.uk', partialsDir: path.join(REPO, 'personal/partials'), templatesDir: path.join(REPO, 'personal/templates') });
      const sessionsTask = tasks.find((t) => t.config?.template?.endsWith('sessions.html'));
      assert.ok(sessionsTask, 'lifePageTasks renders the sessions template');
      const globals = { fitnessIndex: d.index, fitnessActivities: d.activities, siteUrl: 'https://james.ripixel.co.uk' };
      await runSkierTasks([fitnessSessionsViewTask(), sessionsTask], globals);
      const html = await fs.readFile(path.join(out, 'life', 'sessions.html'), 'utf8');
      assert.equal((html.match(/class="ss-card /g) || []).length, d.index.activities.length);
      assert.match(html, /href="\/life\/sessions\/run"/);
      assert.match(html, /<link rel="canonical" href="https:\/\/james\.ripixel\.co\.uk\/life\/sessions" \/>/);
      assert.match(html, /href="\/life\/activity\/colwick-parkrun-2026-10-17"/);
      assert.match(html, /<title>[^<]*sessions/);
      assert.match(html, /IntersectionObserver/);
      const run = await fs.readFile(path.join(out, 'life', 'sessions', 'run.html'), 'utf8');
      assert.match(run, /aria-current="page"[^>]*>Run|href="\/life\/sessions\/run"[^>]*aria-current="page"/);
    } finally {
      await fs.rm(out, { recursive: true, force: true });
    }
  });
});
