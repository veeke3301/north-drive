/*
 North Drive browser smoke, run against a production preview or a dev server.
 Install isolated test tools: npm install --prefix /tmp/nd-qa-tools puppeteer-core @sparticuz/chromium
 Run: QA_DEPS=/tmp/nd-qa-tools node scripts/browser-smoke.mjs http://127.0.0.1:4173/
 This test uses headless Chromium/SwiftShader; it is not an iOS Safari or FPS benchmark.
*/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const requireQA = createRequire(resolve(process.env.QA_DEPS ?? '/tmp/nd-qa-tools', 'package.json'));
const use = async name => (await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer, chromium] = await Promise.all(['puppeteer-core', '@sparticuz/chromium'].map(use));
const url = process.argv[2] ?? 'http://127.0.0.1:4173/';
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--enable-unsafe-swiftshader']
});
const desktopErrors = [], mobileErrors = [];
const sleep = n => new Promise(resolve => setTimeout(resolve, n));
const numeric = (page, selector) => page.$eval(selector, el => Number.parseFloat(el.textContent));
const camera = page => page.$eval('#camera', el => el.dataset.view);
const state = page => page.$eval('#drive', el => el.dataset.state);
async function screenshot(page, name) {
  if (!process.env.QA_SCREENSHOTS) return;
  await page.waitForFunction(() => window.__ndSmoke?.draws > 20);
  await page.screenshot({path: resolve(process.env.QA_SCREENSHOTS, 'north-drive-' + name + '.png')});
}
const speedAtLeast = (page, value) => page.waitForFunction(
  v => Number.parseFloat(document.querySelector('#speed')?.textContent) >= v,
  { timeout: 16000, polling: 150 }, value
);
async function run(key, page, inspect) {
  await page.setCacheEnabled(false);
  await page.evaluateOnNewDocument(() => {
    window.__ndSmoke = { webgl2: 0, draws: 0, pointers: [] };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...rest) {
      const result = getContext.call(this, type, ...rest);
      if (type === 'webgl2' && result) window.__ndSmoke.webgl2++;
      return result;
    };
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const original = WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name] = function(...args) {
        window.__ndSmoke.draws++;
        return original.apply(this, args);
      };
    }
    document.addEventListener('pointerdown', e => {
      const action = e.target?.closest?.('[data-input]')?.dataset.input;
      if (action) window.__ndSmoke.pointers.push({ action, id: e.pointerId, type: e.pointerType, trusted: e.isTrusted });
    }, true);
  });
  const errors = key === 'desktop' ? desktopErrors : mobileErrors;
  page.on('pageerror', e => errors.push(e.message));
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
  assert.equal(response?.status(), 200, 'game entry served successfully');
  await page.waitForSelector('#start', { visible: true, timeout: 15000 });
  await inspect();
  await page.waitForFunction(() => window.__ndSmoke?.webgl2 > 0 && window.__ndSmoke?.draws > 20,
    { timeout: 15000, polling: 150 });
  assert.deepEqual(errors, [], key + ': uncaught page errors');
  console.log(key, await page.evaluate(() => window.__ndSmoke));
}
try {
  const desktop = await browser.newPage();
  await desktop.setViewport({ width: 1100, height: 640, deviceScaleFactor: 1 });
  await run('desktop', desktop, async () => {
    assert.equal(await numeric(desktop, '#speed'), 0);
    await desktop.click('#start');
    const runningState = await state(desktop);
    await screenshot(desktop, 'desktop');
    await desktop.keyboard.down('w');
    await speedAtLeast(desktop, 9);
    await desktop.keyboard.up('w');
    assert.ok(await numeric(desktop, '#gear') >= 1);
    assert.ok(await numeric(desktop, '#rpm') >= 600);
    const first = await camera(desktop);
    await desktop.keyboard.press('c');
    const second = await camera(desktop);
    assert.notEqual(first, second, 'camera switches via C');
    await screenshot(desktop, 'cockpit');
    await desktop.click('#camera');
    const third = await camera(desktop);
    assert.ok(third!==first&&third!==second,'third camera is selectable');
    await desktop.click('#camera');
    assert.equal(await camera(desktop), first, 'camera button cycles back');
    const mute = () => desktop.$eval('#mute', el => el.getAttribute('aria-pressed'));
    const unmuted = await mute();
    await desktop.click('#mute');
    assert.notEqual(await mute(), unmuted, 'mute button updates its accessible state');
    await desktop.click('#mute');
    assert.equal(await mute(), unmuted);
    await desktop.click('#pause');
    const paused = await state(desktop);
    assert.notEqual(paused, runningState);
    const frozenV = await numeric(desktop, '#speed');
    await sleep(350);
    assert.equal(await numeric(desktop, '#speed'), frozenV, 'pause freezes the speed HUD');
    await desktop.click('#resume');
    assert.equal(await state(desktop), runningState);
    await desktop.click('#pause');
    await desktop.click('#restart');
    assert.equal(await numeric(desktop, '#speed'), 0, 'restart resets speed');
    await desktop.click('#pause');
    await desktop.click('#exit');
    assert.equal(await state(desktop), 'menu', 'exit returns to the start screen');
  });
  await desktop.close();
  const phone = await browser.newPage();
  await phone.setViewport({ width: 740, height: 390, deviceScaleFactor: 1, hasTouch: true, isMobile: true, isLandscape: true });
  await run('mobile', phone, async () => {
    await phone.tap('#start');
    await screenshot(phone, 'mobile');
    const points = [];
    for (const [i, control] of ['throttle', 'right', 'handbrake'].entries()) {
      const selector = '[data-input="' + control + '"]';
      assert.ok(await phone.waitForSelector(selector, { visible: true, timeout: 10000 }));
      points.push(await phone.$eval(selector, (el, id) => {
        const box = el.getBoundingClientRect();
        return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2), id };
      }, i + 1));
    }
    assert.equal(new Set(points.map(p => p.x + ':' + p.y)).size, 3, 'touch controls do not overlap at centers');
    const devtools = await phone.createCDPSession();
    const dispatch = (type, touchPoints) => devtools.send('Input.dispatchTouchEvent', { type, touchPoints });
    await dispatch('touchStart', points.slice(0, 2));
    await speedAtLeast(phone, 5);
    await phone.waitForFunction(() => document.querySelectorAll('.pedal.active').length === 2);
    await dispatch('touchStart', points);
    await phone.waitForFunction(() => document.querySelectorAll('.pedal.active').length === 3);
    await dispatch('touchEnd', []);
    await phone.waitForFunction(() => document.querySelectorAll('.pedal.active').length === 0);
    const events = await phone.evaluate(() => window.__ndSmoke.pointers);
    for (const action of ['throttle', 'right', 'handbrake']) {
      assert.ok(events.some(e => e.trusted && e.action === action && e.type === 'touch'), action + ' receives native multi-touch');
    }
    assert.equal(new Set(events.map(e => e.id)).size, 3, 'three distinct pointer IDs');
  });
  console.log('NORTH DRIVE browser smoke passed');
} finally {
  await browser.close();
}
