// Key extraction for the i18n coverage test (also handy for listing keys).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CHAINS, THEMES, CHALLENGES, HIDDEN_BOARDS, JOURNEY_COUNT, journeyLevel, tutorialLevels } from '../src/content.js';
import { ACHIEVEMENTS } from '../src/persist.js';
import { CATALOG_BOARD_KEYS, CATALOG_TIER_KEYS } from '../src/catalog.js';

const ROOT = new URL('..', import.meta.url).pathname;

function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? (f === 'locales' ? [] : files(p)) : /\.(js|ts)$/.test(p) ? [p] : [];
  });
}

const unescape = (s) => s.replace(/\\(['"\\])/g, '$1');

export function sourceKeys() {
  const keys = new Set();
  // Ternary keys are wrapped in N('…') at the call site, so plain calls cover them.
  const call = /(?<![\w.$])(?:T|N)\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/g;
  for (const f of [...files(join(ROOT, 'src')), ...files(join(ROOT, 'native'))]) {
    if (f.endsWith('i18n.js') || f.endsWith('i18n.ts')) continue;
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(call)) keys.add(unescape(m[1] ?? m[2]));
  }
  return keys;
}

export function contentKeys() {
  const keys = new Set();
  const add = (...v) => v.forEach((s) => { if (typeof s === 'string' && s) keys.add(s); });
  for (const c of Object.values(CHAINS)) {
    add(c.name);
    if (!c.catalog) for (const t of c.tiers) add(t.name);
  }
  add(...CATALOG_BOARD_KEYS, ...CATALOG_TIER_KEYS);
  add('Unknown');
  for (const t of THEMES) add(t.name, t.ambience);
  for (let i = 0; i < JOURNEY_COUNT; i++) add(journeyLevel(i).name);
  for (const c of CHALLENGES) {
    if (!c.triple) add(c.name, c.blurb);
  }
  for (const b of HIDDEN_BOARDS) add(b.name, b.statue.name);
  for (const l of tutorialLevels()) { add(l.name); for (const s of l.tutorial.steps) add(s.text); }
  for (const a of ACHIEVEMENTS) add(a.name, a.desc);
  return keys;
}

export const ALL = new Set([...sourceKeys(), ...contentKeys()]);

if (process.argv[1] && process.argv[1].endsWith('i18n-keys.mjs')) console.log(JSON.stringify([...ALL], null, 1));
