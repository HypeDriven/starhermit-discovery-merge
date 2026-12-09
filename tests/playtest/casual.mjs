// Casual persona (2 minutes): taps the big obvious buttons, skips tutorials, merges by visible name.
import { start } from './lib.mjs';
const g = await start('casual', { phone: true });
const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000) | 0;
const log = async (l) => { await g.shot(l); console.log(`## ${l} t=${secs()}s\nNAMES ${JSON.stringify((await g.names()).filter((n) => !/^Empty|^Stage .*locked/.test(n)))}\nTEXT ${(await g.text()).replace(/\n+/g, ' | ').slice(0, 900)}`); };
const where = (n) => n.match(/row \d+, column \d+/)[0];
const cell = (n) => new RegExp(where(n) + '(?!\\d)');
const kind = (n) => n.split(', row')[0];
const tier = (n) => +(n.match(/tier (\d+)/)?.[1] ?? 0);

await log('home');
// Big obvious buttons until a board appears.
for (let i = 0; i < 6; i++) {
  const names = await g.names();
  if (names.some((n) => /row 1, column 1/.test(n))) break;
  const b = [/^Continue/, /^Start$/, /^Play$/, /^Journey/, /^Stage 1,/].find((r) => names.some((n) => r.test(n)));
  if (!b) break;
  await g.tap(b, 1500);
  console.log('tapped', String(b));
  if (String(b) === '/^Start$/') break;
  await log('menu' + i);
}
await g.board().catch((e) => console.log(e.message));
await log('board');

let k = 0, stage = 1;
const failed = new Set();
const play0 = Date.now();
while (Date.now() - play0 < 330000 && k < 200) {
  let names = await g.names();
  const cells = names.filter((n) => /row \d+, column \d+/.test(n));
  if (!cells.length || names.some((n) => /^Next/.test(n))) {
    await log(`stage${stage}-end`);
    const next = names.find((n) => /^(Next stage|Next|Continue|Claim|OK|Got it|Start|Resume|Done|Close)/i.test(n));
    console.log('end button', next);
    if (!next || stage > 6) break;
    await g.tap(next, 1500);
    if ((await g.names()).includes('Start')) await g.tap(/^Start$/, 1000);
    await g.board().catch(() => {});
    stage++; await log(`stage${stage}-start`);
    continue;
  }
  k++;
  const items = cells.filter((n) => !/^Empty|generator/i.test(n));
  // Try handing in anything of tier 2+ once per kind and piece count.
  const want = [...items].sort((a, b) => tier(b) - tier(a)).find((n) => tier(n) >= 2 && !failed.has(stage + kind(n)));
  if (want) {
    // Casual: select the piece, then tap the lit request chip at the top.
    await g.tap(cell(want), 600);
    const chip = (await g.names()).find((n) => /^Requests: /.test(n));
    await log(`selected-${k}`);
    const before = await g.text();
    if (chip) await g.tap(/^Requests: .*(✓|ready|Deliver)/i, 100) || await g.tap(chip, 100);
    await g.wait(900);
    await log(`chip-${k}`);
    if ((await g.names()).includes(want)) {
      failed.add(stage + kind(want));
      if ((await g.names()).some((n) => /^(Deliver|Hint: )/.test(n))) {
        if (await g.tap(/^Deliver(?! \(select)/, 1200)) failed.delete(stage + kind(want));
        // drawer: try tapping outside first, as a thumb would
        await g.page.touchscreen.tap(370, 500); await g.wait(700); await log(`outside-${k}`);
        if ((await g.names()).some((n) => /^(Deliver|Hint: )/.test(n))) { console.log('outside tap did not close drawer'); await g.tap(/^Requests$/, 800); }
      }
    }
    continue;
  }
  let pair;
  for (let i = 0; i < items.length && !pair; i++) for (let j = i + 1; j < items.length; j++) if (kind(items[i]) === kind(items[j])) { pair = [items[i], items[j]]; break; }
  if (pair) {
    console.log(k, 'merge', pair[0], '->', where(pair[1]), `t=${secs()}`);
    await g.drag(cell(pair[0]), cell(pair[1]));
    const after = await g.names();
    if (after.includes(pair[0]) && after.includes(pair[1])) { console.log('merge did nothing'); await log('nomerge-' + k); await g.tap(cell(pair[0]), 300); await g.tap(cell(pair[1]), 700); }
  } else {
    const gens = cells.filter((n) => /generator/i.test(n));
    if (!gens.length) { console.log('no generator'); break; }
    console.log(k, 'tap', gens[k % gens.length]);
    await g.tap(cell(gens[k % gens.length]), 600);
    if (k % 7 === 0) console.log('  text', (await g.text()).replace(/\n+/g, ' | ').slice(0, 400));
  }
  if (k % 8 === 0) await log(`s${stage}-m${k}`);
  if (k === 12) { await g.tap(/^Hint/, 1200); await log('hint'); }
}
await log('final');
await g.done();
