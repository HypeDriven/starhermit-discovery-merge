// Shared harness for playtest scripts: serves the package, opens Chrome and
// exposes real input (mouse or touch) at the on-screen position of controls,
// found by their accessible name in the runtime's mirror (#starhermit-access).
//   import { start } from './lib.mjs';
//   const g = await start('phone', { phone: true });
//   await g.tap(/^Play$/); await g.shot('modes'); console.log(await g.names());
//   await g.done();
// g.tap(nameOrRegex) -> false if no such control; g.names() lists control names
// (board cells are named like "Field Kit …, row 1, column 2"); g.text() is all
// on-screen text; g.drag(fromName, toName); g.key('Enter'); g.wait(ms); g.shot(label).
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve(import.meta.dirname, '../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ts': 'text/plain', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.opus': 'audio/ogg' };

export async function start(persona, { phone = false, query = '?webgl2&quality=quantum&unpack-textures', board2d = true } = {}) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
    if (path === 'api/v1/time') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ serverTime: Date.now(), serverTimeIso: new Date().toISOString() }));
    const file = join(root, path);
    if (path.includes('..') || /^(tests|tools|node_modules|\.)/.test(path) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
      ...JSON.parse(process.env.CHROME_EXTRA_ARGS || '[]')],
  });
  const viewport = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport, isMobile: phone, hasTouch: phone, locale: 'en-US' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver|\/api\/|No available adapters/.test(m.text() + (m.location().url ?? ''))) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/${query}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 120000 });
  await page.locator('#starhermit-access [role=button], #starhermit-access button').first().waitFor({ state: 'attached', timeout: 90000 }).catch(() => console.log('no mirror yet', errors));
  await page.waitForTimeout(3000);
  const out = join(root, 'out/playtest', persona);
  mkdirSync(out, { recursive: true });
  let n = 0;
  const mirror = page.locator('#starhermit-access');
  const find = (name) => mirror.getByRole('button', { name }).or(mirror.getByRole('checkbox', { name })).first();
  const center = async (name) => {
    const el = find(name);
    if (!(await el.count())) return null;
    const b = await el.boundingBox();
    return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const g = {
    page, errors, viewport,
    wait: (ms) => page.waitForTimeout(ms),
    async tap(name, pause = 600) {
      const p = await center(name);
      if (!p) return false;
      if (phone) await page.touchscreen.tap(p.x, p.y); else { await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up(); }
      await page.waitForTimeout(pause);
      return true;
    },
    async drag(from, to) {
      const a = await center(from), b = await center(to);
      if (!a || !b) return false;
      if (phone) {
        const cdp = await ctx.newCDPSession(page);
        const send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
        await send('touchStart', a);
        for (let i = 1; i <= 8; i++) { await send('touchMove', { x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }); await page.waitForTimeout(40); }
        await send('touchEnd');
      } else { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 8 }); await page.mouse.up(); }
      await page.waitForTimeout(600);
      return true;
    },
    async key(k, pause = 400) { await page.keyboard.down(k); await page.waitForTimeout(80); await page.keyboard.up(k); await page.waitForTimeout(pause); },
    // After Start: waits out the Ready/Set/Go countdown until board cells exist (slow on software GL).
    async board() { await find(/row 1, column 1/).waitFor({ state: 'attached', timeout: 240000 }); await mirror.getByText(/^(Ready|Set|Go!)$/).waitFor({ state: 'detached', timeout: 240000 }); await page.waitForTimeout(500); },
    names: () => mirror.locator('[role=button],button,[role=checkbox]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.textContent)),
    text: () => mirror.innerText(),
    async shot(label = '') { const f = join(out, `${String(++n).padStart(2, '0')}${label && '-' + label}.png`); await page.screenshot({ path: f, timeout: 120000 }).catch((e) => console.log('screenshot failed', e.message)); console.log('shot', f); },
    async done() { console.log('console errors:', JSON.stringify(errors)); await browser.close(); server.close(); },
  };
  if (board2d) {
    await g.tap(/^Settings$/, 1000);
    await g.tap(/^Use 2D board/, 800);
    if (!(await g.tap(/^Done$/, 800))) await g.key('Escape');
  }
  return g;
}
