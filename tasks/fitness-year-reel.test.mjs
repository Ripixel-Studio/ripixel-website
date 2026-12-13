// @ts-check
// Run with `npm test`. The year reel (reel/, tasks/fitness-year-reel.mjs): its timeline on
// the beat, the Story cut's split, and — when the box has Chrome — a real render.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FPS, BEAT, STORY_MAX, SCENE_BEATS, timeline, totalFrames, storyParts } from '../reel/timeline.mjs';

const IDS = ['cover', 'start', 'numbers', 'days', 'arc', 'clock', 'races', 'pbs', 'mix', 'awards', 'offclock', 'next'];
const deckOf = (/** @type {string[]} */ ids) => ({ cards: ids.map((id, i) => ({ id, n: i + 1, outOf: ids.length })) });

describe('the reel timeline', () => {
  test('constants: 30 fps, a beat of 15 frames, Story parts up to 58 s', () => {
    assert.equal(FPS, 30);
    assert.equal(BEAT, 15);
    assert.equal(STORY_MAX, 1740);
    assert.deepEqual(Object.keys(SCENE_BEATS), IDS);
  });
  test('a full year: twelve scenes back to back, 77 s, every scene on the beat', () => {
    const tl = timeline(deckOf(IDS));
    assert.deepEqual(tl.map((s) => s.id), IDS);
    assert.equal(totalFrames(tl), 2310);
    assert.ok(tl.every((s) => s.frames % BEAT === 0));
    assert.equal(tl[0].from, 0);
    for (let i = 1; i < tl.length; i++) assert.equal(tl[i].from, tl[i - 1].from + tl[i - 1].frames);
  });
  test('each scene holds one beat before it ends', () => {
    for (const s of timeline(deckOf(IDS))) assert.equal(s.hold, s.frames - BEAT);
  });
  test('the Story cut: two parts, each at most 58 s, split only between scenes, every scene once in order', () => {
    const tl = timeline(deckOf(IDS));
    const parts = storyParts(tl);
    assert.equal(parts.length, 2);
    assert.ok(parts.every((p) => p.frames <= STORY_MAX));
    assert.deepEqual(parts.flatMap((p) => p.ids), IDS);
    assert.deepEqual(parts.map((p) => p.part), [1, 2]);
    assert.equal(parts[0].from, 0);
    assert.equal(parts[1].from, parts[0].frames);
    const starts = new Set(tl.map((s) => s.from));
    assert.ok(parts.every((p) => starts.has(p.from)));
  });
  test('a short year: one part', () => {
    assert.equal(storyParts(timeline(deckOf(['cover', 'numbers', 'next']))).length, 1);
  });
  test('a card with no scene length is left out of the timeline', () => {
    assert.deepEqual(timeline(deckOf(['cover', 'mystery', 'next'])).map((s) => s.id), ['cover', 'next']);
  });
});
