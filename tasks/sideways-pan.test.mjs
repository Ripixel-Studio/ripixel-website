// @ts-check
// A phone widens its viewport to fit anything past the right edge, and overflow on <body>
// cannot stop it (it is handed to the viewport). The full-width wrapper has to clip, with
// `clip` and not `hidden`, which would make it a scroller and unstick the masthead.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('the page wrapper clips what waits off to the side', () => {
  const css = fs.readFileSync(new URL('../personal/assets/styles/main/styles.css', import.meta.url), 'utf8');
  const rules = [...css.matchAll(/^\.zine-content\s*\{([^}]*)\}/gm)].map((m) => m[1]).join('\n');
  assert.match(rules, /overflow-x:\s*clip/);
  assert.doesNotMatch(rules, /overflow(-x|-y)?:\s*(hidden|auto|scroll)/);
});
