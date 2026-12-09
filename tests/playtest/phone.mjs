// First-time phone player: Journey stages in order, using only visible names.
import { start } from './lib.mjs';
const g = await start('phone', { phone: true });
const t0 = Date.now();
const secs = () => Math.round((Date.now() - t0) / 1000);
const esc = (s) => new RegExp('^' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
const text = async () => (await g.text()).replace(/\n+/g, ' | ');
const log = async (l, shot = true) => {
  console.log(`--- [${secs()}s] ${l}\nTEXT: ${(await text()).slice(0, 1800)}\nNAMES: ${JSON.stringify((await g.names()).filter((n) => !/^Empty|locked/.test(n)))}`);
  if (shot) await g.shot(l);
};
const key = (n) => n.replace(/,? row \d+, column \d+.*$/, '');

await log('title');
await g.tap(/^Play$/, 1200); await log('modes');
await g.tap(/^Journey\. /, 1200); await log('stages');
await g.tap(/^Stage 1,/, 1200); await log('s1-setup');

async function play(label) {
  let moves = 0, stale = 0, last = '';
  const from = Date.now();
  while (moves < 90 && Date.now() - from < 120000 && secs() < 400) {
    const all = await g.names();
    if (all.some((n) => /^(Next stage|Retry)$/.test(n))) break;
    const cells = all.filter((n) => /row \d+, column \d+/.test(n));
    const pieces = cells.filter((n) => !/^Empty|generator|crate/i.test(n));
    let did = null;
    const d = all.find((n) => /^Deliver (?!\(select)/.test(n));
    if (d) { await g.shot(label + '-ready'); await g.tap(esc(d), 700); did = d; }
    if (!did) {
      for (let i = 0; i < pieces.length && !did; i++) for (let j = 0; j < pieces.length; j++) {
        const a = pieces[i], b = pieces[j];
        if (i !== j && key(a).replace(/, webbed|webbed /i, '') === key(b).replace(/, webbed|webbed /i, '') && !/web/i.test(a)) {
          if (moves % 2) await g.drag(esc(a), esc(b)); else { await g.tap(esc(a), 200); await g.tap(esc(b), 400); }
          did = `merge ${a} -> ${b}`; break;
        }
      }
    }
    if (!did) {
      const gens = all.filter((n) => /generator/i.test(n));
      if (!gens.length) { await log(label + '-nogen'); break; }
      await g.tap(esc(gens[moves % gens.length]), 400); did = 'tap ' + gens[moves % gens.length];
    }
    console.log(label, moves, did);
    const now = JSON.stringify(cells);
    stale = now === last ? stale + 1 : 0; last = now;
    if (stale === 5) await log(label + '-stuck');
    if (stale > 9) break;
    if (++moves === 2 || moves % 8 === 0) await log(`${label}-m${moves}`);
  }
  await g.wait(1200); await log(label + '-end');
}

for (let s = 1; s <= 7 && secs() < 290; s++) {
  if (await g.tap(/^Start$/, 800)) await g.board();
  await log(`s${s}-board`, true);
  if (s <= 2) { const u = (await g.names()).find((n) => /^Requests: /.test(n)); console.log('unfillable request:', u); if (u) { await g.tap(esc(u), 900); await log(`s${s}-unfillable`); } }
  await play('s' + s);
  if (!(await g.tap(/^Next stage$/, 1500))) break;
}
// Stage 8 (move limit): a careless player who shuffles pieces about until out of actions.
if (await g.tap(/^Start$/, 800)) await g.board();
await log('s8-loss-board');
{ // first-timer changes their mind: select one piece, then tap a different one
  await g.tap(/generator for Sunken/, 600); await g.tap(/generator for Expedition/, 600);
  await g.tap(/^Clay Shard, tier 1, row/, 400); await g.tap(/^Field Brush, tier 1, row (?!4, column 5)/, 300); await log('mismatch');
}
for (let m = 0; m < 160 && secs() < 440; m++) {
  const all = await g.names();
  if (all.some((n) => /^Retry$/.test(n))) break;
  const pieces = all.filter((n) => /tier \d+, row/.test(n) && !/web/i.test(n));
  const key2 = (n) => n.replace(/,? row \d+.*$/, '');
  let pair;
  for (const a of pieces) { const b = pieces.find((x) => x !== a && key2(x) === key2(a)); if (b) { pair = [a, b]; break; } }
  try {
    if (all.some((n) => /^Empty/.test(n)) && (m % 3 || !pair)) await g.tap(/generator/, 150);
    else if (pair) await g.drag(esc(pair[0]), esc(pair[1]));
    else { const d = all.find((n) => /^Deliver (?!\(select)/.test(n)); if (d) await g.tap(esc(d), 300); }
  } catch (e) { console.log('tap missed', e.name); }
  if (m % 25 === 3) await log('loss-m' + m);
}
await g.wait(1500); await log('loss-result');
if (await g.tap(/^Retry$/, 1500)) await log('retry');
if (await g.tap(/^(Pause|Menu)/, 1000)) await log('pause');
for (const n of [/^(Quit|Leave|Main menu|Menu|Home|Back to|Exit)/, /^(Main menu|Menu|Home|Back|Quit|Leave)/]) if (await g.tap(n, 1500)) await log('left');
await g.tap(/^Play$/, 1200);
await g.tap(/^Journey\. /, 1500); await log('stage-list');
await g.done();
