// Competitive desktop persona: plays by what is visible (cell names, request cards).
import { start } from './lib.mjs';
import { CHAINS } from '../../src/content.js';
const g = await start('desktop');
const t0 = Date.now();
const kind = {};
for (const [c, v] of Object.entries(CHAINS)) v.tiers.forEach((t, i) => { kind[t.name] = { chain: c, tier: i, chainName: v.name }; });
const text = async () => (await g.text()).replace(/\n+/g, ' | ');
const say = async (l) => console.log(`--- ${l} [${Math.round((Date.now() - t0) / 1000)}s]: ${(await text()).slice(0, 1400)}`);
const esc = (s) => new RegExp('^' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
const cells = async () => (await g.names()).filter((n) => /row \d+, column \d+/.test(n)).map((name) => {
  const p = name.match(/^(.*?), tier (\d), (cobwebbed)?/);
  return { name, gen: name.match(/^Field Kit generator for (.*?),/)?.[1], empty: name.startsWith('Empty'), ...(p ? { ...kind[p[1]], item: p[1], webbed: !!p[3] } : {}) };
});
const needs = async () => {
  const part = (await text()).split('| Requests |')[1]?.split('| score |')[0] ?? '';
  return [...part.matchAll(/([^|]+?) \| (\d+)\/(\d+)/g)].map((m) => ({ ...kind[m[1].trim()], item: m[1].trim(), left: m[3] - m[2] })).filter((n) => n.chain && n.left > 0);
};
const over = async () => (await g.names()).some((n) => n === 'Retry');
const click = async (n, p = 350) => (await g.names()).includes(n) && g.tap(esc(n), p).catch(() => console.log('click timed out', n));
const state = async () => (await g.names()).join() + (await g.text()).match(/(\d+)\s+actions/)?.[1];
const settle = async (before) => { for (let i = 0; i < 20 && (await state()) === before; i++) await g.wait(300); await g.wait(350); };
let shotNoDeliver = 0;
const left = () => 450000 - (Date.now() - t0);

async function play(label, { max = 160, every = 12 } = {}) {
  let i = 0, stuck = 0, prev = '';
  for (; i < max && !(await over()) && left() > 0; i++) {
    const cs = await cells(), ns = await needs();
    if (!cs.length) { await g.wait(800); continue; }
    const sig = cs.map((c) => c.name).join();
    if (sig === prev) { if (++stuck > 4) { console.log('STUCK'); await g.shot(label + '-stuck'); await say('stuck'); break; } } else stuck = 0;
    prev = sig;
    const before = await state();
    const pieces = cs.filter((c) => c.item);
    if (await g.tap(/^Deliver selected piece$/, 400)) { await settle(before); continue; }
    const d = pieces.find((c) => !c.webbed && ns.some((n) => n.item === c.item));
    if (d) {
      await click(d.name);
      if (!(await g.tap(/^Deliver selected piece$/, 600))) { console.log('no deliver button for', d.name, (await text()).slice(-400)); if (!shotNoDeliver++) await g.shot(label + '-nodeliver'); }
    } else {
      const top = (ch) => Math.max(-1, ...ns.filter((n) => n.chain === ch).map((n) => n.tier));
      let pair;
      for (const a of pieces.filter((c) => !c.webbed && c.tier < top(c.chain)).sort((a, b) => b.tier - a.tier)) {
        const mates = pieces.filter((b) => b !== a && b.item === a.item);
        const b = mates.find((m) => m.webbed) ?? mates[0];
        if (b) { pair = [a, b]; break; }
      }
      if (pair) { await click(pair[0].name, 150); await click(pair[1].name); }
      else {
        const deficit = (ch) => ns.filter((n) => n.chain === ch).reduce((s, n) => s + n.left * 2 ** n.tier, 0) - pieces.filter((c) => c.chain === ch && c.tier <= top(ch)).reduce((s, c) => s + 2 ** c.tier, 0);
        const gen = cs.filter((c) => c.gen).map((c) => ({ c, v: deficit(Object.keys(CHAINS).find((k) => CHAINS[k].name === c.gen)) })).sort((a, b) => b.v - a.v)[0];
        await click(gen.c.name);
      }
    }
    await settle(before);
    if (i % every === every - 1) await g.shot(`${label}-${i + 1}`);
  }
  await g.wait(1800); await g.shot(label + '-end'); await say(`${label} end after ${i} loop actions`);
  console.log(label, 'NAMES', JSON.stringify((await g.names()).filter((n) => !/row \d/.test(n))));
}
const begin = async (label) => { await g.shot(label + '-setup'); await say(label + ' setup'); await g.tap(/^Start$/, 800); await g.board(); await g.shot(label + '-board'); await say(label + ' board'); };
const modes = async () => { await g.tap(/^Home$/, 1000); await g.tap(/^Play$/, 1000); };


// Run B: Challenges (lose, win, Crowded Shelves, Brisk), pause, then the Daily.
const chal = async (re) => { await g.tap(/^Home$/, 800); await g.tap(/^Play$/, 800); await g.tap(/^Challenge\./, 1000); if (!(await g.tap(re, 1000))) console.log('missing', String(re), JSON.stringify(await g.names())); };
const kit = /^Field Kit generator/;
await g.tap(/^Play$/, 800); await g.tap(/^Challenge\./, 1000); await g.shot('challenges'); await say('challenges');
await g.tap(/^Frugal Hands/, 1000); await begin('frugal');
for (let i = 0; i < 40 && !(await over()) && left() > 330000; i++) { const b = await state(); await g.tap(kit, 200); await settle(b); }
await g.wait(1500); await g.shot('frugal-lost'); await say('frugal lost');
await g.tap(/^Retry$/, 1000); if ((await g.names()).includes('Start')) await g.tap(/^Start$/, 800); await g.board(); await play('frugalwin', { every: 100, max: 60 });
if (left() > 90000) { await chal(/^Crowded Shelves/); await begin('crowded'); await g.key('Escape', 800); await g.shot('pause'); await say('pause'); await g.key('Escape', 800); await play('crowded', { every: 20, max: 80 }); }
if (left() > 40000) { await g.tap(/^Home$/, 800); await g.tap(/^Play$/, 800); await g.tap(/^Daily/, 1000); await begin('daily'); await g.key('h', 900); await g.shot('daily-hint'); await play('daily', { every: 20, max: 80 }); }
await g.done();
