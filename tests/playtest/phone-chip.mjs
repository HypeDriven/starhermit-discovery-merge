// Tap a request chip that cannot be filled yet and see what the game says.
import { start } from './lib.mjs';
const g = await start('phone', { phone: true });
for (const n of [/^Play$/, /^Journey\. /, /^Stage 1,/]) await g.tap(n, 1200);
await g.tap(/^Start$/, 800); await g.board(); await g.wait(4000);
const log = async (l) => { console.log(l, (await g.text()).replace(/\n+/g, ' | '), JSON.stringify((await g.names()).filter((x) => !/^Empty/.test(x)))); await g.shot(l); };
await log('before');
console.log(await g.tap(/^Requests: /, 2500)); await log('chip');
await g.done();
