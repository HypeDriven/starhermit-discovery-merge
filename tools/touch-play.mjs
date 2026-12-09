// Runs the packaged cabinet on Chromium's touch input and checks the visible UI.
// node tools/touch-play.mjs PACKAGE [RELEASE_ENGINE_DIR] [SCREENSHOTS]
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { createGame, applyCommand, legalActions } from '../src/engine/rules.js';
import { HIDDEN_BOARDS, hiddenLevel, itemLabel, journeyLevel } from '../src/content.js';

const root = resolve(process.argv[2] ?? '.');
const engine = process.argv[3] && resolve(process.argv[3]);
const shots = resolve(process.argv[4] ?? 'test-results/touch');
mkdirSync(shots, { recursive: true });
const version = /^engine\.version=(.+)$/m.exec(readFileSync(join(root, 'starhermit.txt'), 'utf8'))[1];
const engineUrl = `https://engine.starhermit.com/engine/${version}/`;
const mime = {
  '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript',
  '.ts': 'text/plain', '.wasm': 'application/wasm', '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav',
};
const type = (path) => mime[extname(path)] ?? 'application/octet-stream';
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/api/v1/time') {
    const now = new Date();
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ serverTime: +now, serverTimeIso: now.toISOString() }));
    return;
  }
  const file = resolve(root, '.' + (path === '/' ? '/index.html' : decodeURIComponent(path)));
  try {
    assert.ok(file.startsWith(root + '/'));
    res.writeHead(200, { 'content-type': type(file) }).end(readFileSync(file));
  } catch {
    res.statusCode = 404;
    res.end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/?webgl2&quality=quantum&unpack-textures`;
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const width = Number(process.env.TOUCH_WIDTH || 390);
  const height = Number(process.env.TOUCH_HEIGHT || 844);
  const dpr = Number(process.env.TOUCH_DPR || 1);
  const board2d = process.env.TOUCH_3D !== '1';
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, locale: 'en-US' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if ((message.type() === 'error' || message.type() === 'warning') && !/GL Driver Message|\/api\//.test(message.text() + (message.location().url ?? ''))) {
      errors.push(message.text());
    }
  });
  page.on('response', (reply) => { if (reply.status() >= 400 && !/\/api\//.test(reply.url())) errors.push(`${reply.status()} ${reply.url()}`); });
  if (engine) await page.route(engineUrl + '**', async (route) => {
    const file = join(engine, new URL(route.request().url()).pathname.slice(new URL(engineUrl).pathname.length));
    await route.fulfill({ body: readFileSync(file), headers: { 'content-type': type(file), 'access-control-allow-origin': '*' } });
  });
  const mirror = page.locator('#starhermit-access');
  const button = (name) => mirror.getByRole('button', { name, exact: typeof name === 'string' });
  const heading = (name) => mirror.getByRole('heading', { name, exact: true });
  const shot = (name) => page.screenshot({ path: join(shots, name + '.png') });
  const cdp = await ctx.newCDPSession(page);
  const swipe = async (from, to) => {
    const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    });
    await send('touchStart', from.x, from.y);
    for (let step = 1; step <= 8; step++) {
      await send('touchMove', from.x + (to.x - from.x) * step / 8, from.y + (to.y - from.y) * step / 8);
      await page.waitForTimeout(40);
    }
    await send('touchEnd');
    await page.waitForTimeout(450);
  };
  const touch = async (target) => {
    await target.first().waitFor({ state: 'attached' });
    await page.waitForTimeout(120);
    for (let attempt = 0; attempt < 6; attempt++) {
      const box = await target.first().boundingBox();
      assert.ok(box, 'Missing touch target');
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      assert.ok(x > 0 && x < width, `Off-screen touch target at ${x}, ${y}`);
      if (y > 10 && y < height - 10) {
        await page.touchscreen.tap(x, y);
        return;
      }
      const top = Math.round(height * 0.42);
      const bottom = Math.round(height * 0.84);
      await swipe({ x, y: y >= height - 10 ? bottom : top }, { x, y: y >= height - 10 ? top : bottom });
    }
    assert.fail(`Touch target remains off-screen: ${await target.first().getAttribute('aria-label')}`);
  };
  const boot = async () => {
    await page.goto(url, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 });
    assert.equal(await page.locator('html').getAttribute('data-starhermit'), 'running', errors.join('\n'));
    await button('Play').waitFor({ state: 'attached' });
    await page.waitForTimeout(850);
  };
  function cellPattern(cell, state) {
    const row = Math.floor(cell / state.cols) + 1;
    const col = cell % state.cols + 1;
    return `row ${row}, column ${col}`;
  }
  const cell = (index, state) => button(new RegExp(cellPattern(index, state) + '(?:[.,]|$)'));
  const cellName = async (index, state) => (await cell(index, state).getAttribute('aria-label')) ?? '';
  const waitForBoard = async (state) => {
    await cell(state.cells.findIndex((item) => item?.kind === 'generator'), state).waitFor({ state: 'attached' });
    await mirror.getByText(/^(Ready|Set|Go!)$/).waitFor({ state: 'detached' });
  };
  const touchCell = async (index, state) => {
    if (!board2d) {
      await touch(cell(index, state));
      return;
    }
    // The StarHermit 1.56 mirror can double-count the origin inside a grid.
    // Positions here follow the board's drawn grid and keep the input on the canvas.
    const gap = 6;
    const top = 98;
    const bottom = height - 60;
    const size = Math.max(41.6, Math.min(86,
      (width - 32 - gap * (state.cols - 1)) / state.cols,
      (bottom - top - 32 - gap * (state.rows - 1)) / state.rows));
    const x = width / 2 + (index % state.cols - (state.cols - 1) / 2) * (size + gap);
    const y = (top + bottom) / 2 + (Math.floor(index / state.cols) - (state.rows - 1) / 2) * (size + gap);
    await page.touchscreen.tap(x, y);
  };
  async function act(command, state) {
    console.log('Touch action', JSON.stringify(command));
    const after = applyCommand(state, command);
    assert.ok(after.ok, JSON.stringify(command));
    let changed = command.to ?? command.cell;
    if (command.type === 'tap') {
      await touchCell(command.cell, state);
      changed = after.events.find((e) => e.type === 'spawn').cell;
    } else if (command.type === 'merge') {
      await touchCell(command.from, state);
      await touchCell(command.to, state);
    } else if (command.type === 'deliver') {
      await touchCell(command.cell, state);
      await page.waitForTimeout(200);
      await touch(button('Requests'));
      await touch(button('Deliver selected piece'));
      if (after.state.status === 'active') await touch(button('Requests'));
    }
    if (after.state.status === 'active') {
      const item = after.state.cells[changed];
      const name = item ? itemLabel(item.chain, item.tier) : 'Empty cell';
      await button(new RegExp(name + '.*' + cellPattern(changed, state))).waitFor({ state: 'attached' });
      await page.waitForTimeout(350);
    }
    return after.state;
  }
  async function solve(state) {
    const buildPiece = async (chain, tier) => {
      let available = state.cells.findIndex((item) => item?.kind === 'piece' && item.chain === chain && item.tier === tier && !item.webbed);
      if (available >= 0) return available;
      const actions = legalActions(state);
      const match = actions.merges.find((candidate) => candidate.chain === chain && candidate.tier === tier - 1);
      if (match) {
        state = await act({ type: 'merge', from: match.from, to: match.to }, state);
        return match.to;
      }
      if (tier === 0) {
        const kit = actions.taps.find((candidate) => candidate.chain === chain);
        state = await act({ type: 'tap', cell: kit.cell }, state);
        return state.cells.findIndex((item) => item?.kind === 'piece' && item.chain === chain && item.tier === 0 && !item.webbed);
      }
      // Greedy play is enough for First Shelf, which has just one generator.
      for (let tries = 0; tries < 20; tries++) {
        const actions = legalActions(state);
        const merge = actions.merges.filter((candidate) => candidate.chain === chain && candidate.tier < tier)
          .sort((a, b) => b.tier - a.tier)[0];
        if (merge) state = await act({ type: 'merge', from: merge.from, to: merge.to }, state);
        else state = await act({ type: 'tap', cell: actions.taps.find((candidate) => candidate.chain === chain).cell }, state);
        available = state.cells.findIndex((item) => item?.kind === 'piece' && item.chain === chain && item.tier === tier && !item.webbed);
        if (available >= 0) return available;
      }
      assert.fail(`Could not create ${chain} tier ${tier}`);
    };
    for (const request of state.requests) {
      for (const need of request.needs) {
        for (let i = 0; i < need.count; i++) {
          const cell = await buildPiece(need.chain, need.tier);
          state = await act({ type: 'deliver', cell, request: request.id }, state);
        }
      }
    }
    assert.equal(state.status, 'won');
    await heading('Results').waitFor({ state: 'attached' });
  }

  try {
    await boot();
    if (board2d) {
      await touch(button('Settings'));
      const mode = mirror.getByRole('checkbox', { name: 'Use 2D board (accessible fallback)' });
      await touch(mode);
      await page.waitForFunction(() => Array.from(document.querySelectorAll('#starhermit-access [role=checkbox]'))
        .some((node) => node.getAttribute('aria-label') === 'Use 2D board (accessible fallback)' && node.getAttribute('aria-checked') === 'true'));
      await touch(button('Done'));
    }
    console.log('Touch navigation: Journey, First Shelf, Start');
    assert.equal(await button(/^Hidden panel/).count(), 0);
    await touch(button(/^Journey\./));
    await touch(button(/^Stage 1, First Shelf/));
    await touch(button('Start'));
    let state = createGame(journeyLevel(0));
    await waitForBoard(state);
    await solve(state);
    await shot('first-shelf-results');
    console.log('Touch navigation: Hidden panel, The False Bottom, Start');
    await touch(button('Hidden panel'));
    await touch(button(/^The False Bottom\./));
    await touch(button('Start'));
    state = createGame(hiddenLevel(HIDDEN_BOARDS[0].id));
    await waitForBoard(state);
    assert.match(await cellName(6, state), /cobwebbed/);
    state = await act({ type: 'merge', from: 5, to: 6 }, state);
    assert.match(await cellName(6, state), /Surveyor’s Pick/);
    await shot('statue-discovered');
    console.log('Touch navigation: Pause, reload, Resume paused board');
    await touch(button('Pause'));
    await button('Resume').waitFor({ state: 'attached' });
    await boot();
    await touch(button('Resume paused board'));
    await waitForBoard(state);
    assert.match(await cellName(6, state), /Surveyor’s Pick/);
    assert.match(await cellName(5, state), /Empty cell/);
    await shot('resumed-merge');
    await solve(state);
    await shot('hidden-board-results');
    await touch(button('Hidden panel'));
    await button(/^The Hinged Herbarium\./).waitFor({ state: 'attached' });
    await boot();
    await touch(button('Codex'));
    await mirror.getByText('Brass Hare', { exact: true }).waitFor({ state: 'attached' });
    await shot('saved-codex');
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}×${height} at DPR ${dpr}, ${board2d ? '2D' : '3D'}: First Shelf, hidden panel, cobweb merge, reload and resume, delivery, next compartment and saved Brass Hare`);
  } catch (error) {
    console.error(error, errors);
    console.error(await mirror.innerText().catch(() => 'No accessibility tree'));
    await shot('failure').catch((screenshotError) => console.error(screenshotError.message));
    throw error;
  } finally {
    await ctx.close();
  }
} finally {
  await browser?.close();
  server.close();
}
