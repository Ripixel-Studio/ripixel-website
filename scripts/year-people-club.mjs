#!/usr/bin/env node
// @ts-check
/**
 * The running club's year for tasks/year-people/<year>.json's `club` field, from its site's
 * public results: node scripts/year-people-club.mjs <club site checkout> <year>
 * Counts only, never names. James, guests and anonymous runners are left out of `runners`.
 */
import fs from 'node:fs';
import path from 'node:path';

const [dir, year] = process.argv.slice(2);
if (!dir || !/^\d{4}$/.test(year || '')) { console.error('usage: year-people-club.mjs <club site checkout> <year>'); process.exit(2); }
const results = path.join(dir, 'content/results');
/** @type {Set<string>} */
const who = new Set();
let km = 0;
const sundays = fs.readdirSync(results).filter((f) => f.startsWith(year)).sort().map((f) => {
  const s = fs.readFileSync(path.join(results, f), 'utf8');
  const runs = [...s.matchAll(/runner: (\S+)\n\s+distance: ([\d.]+)/g)];
  for (const [, id, d] of runs) { who.add(id); km += Number(d); }
  const photo = s.match(/mainPhoto: (\/images\/races\/\S+)/)?.[1];
  return { date: f.slice(0, 10), runners: runs.length, photo: photo ? `https://binghamsundayrunningclub.co.uk${photo}` : '' };
});
const known = [...who].filter((id) => {
  if (id === 'james' || id === 'guest') return false;
  try { return !JSON.parse(fs.readFileSync(path.join(dir, 'content/runners', `${id}.json`), 'utf8')).anonymous; } catch { return false; }
});
console.log(JSON.stringify({ source: 'binghamsundayrunningclub.co.uk (its public results)', sundays, km: Math.round(km), runners: known.length }, null, 1));
