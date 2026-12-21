/*
 Production PWA smoke: npm install --prefix /tmp/nd-qa-tools puppeteer-core @sparticuz/chromium
 QA_DEPS=/tmp/nd-qa-tools node scripts/pwa-browser-smoke.mjs dist [next-dist]
 If next-dist is supplied, use a separately built revision with different HTML and a different worker.
 Uses a loopback host at the GitHub Pages project subpath, then temporarily drops that origin's requests.
*/
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const [first = 'dist', next] = process.argv.slice(2);
const requireQA = createRequire(resolve(process.env.QA_DEPS ?? '/tmp/nd-qa-tools', 'package.json'));
const use = async name => (await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer, chromium] = await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
let activeDir = resolve(first), offline = false;
if (next) {
  assert.notDeepEqual(await readFile(resolve(first,'sw.js')), await readFile(resolve(next,'sw.js')), 'update fixture changes sw.js');
  assert.notDeepEqual(await readFile(resolve(first,'index.html')), await readFile(resolve(next,'index.html')), 'update fixture changes HTML');
}
const prefix = '/north-drive/';
const mime = { '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json', '.json':'application/json', '.html':'text/html' };
const server = createServer(async (req, res) => {
  if (offline) return req.socket.destroy();
  const path = new URL(req.url,'http://127.0.0.1').pathname;
  if (path === '/outside-probe/') {
    res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});
    return res.end('<!doctype html><title>Outside PWA scope</title>');
  }
  if (!path.startsWith(prefix)) { res.writeHead(404); return res.end(); }
  const file = resolve(activeDir, decodeURIComponent(path.slice(prefix.length)) || 'index.html');
  if (!file.startsWith(activeDir+sep)) { res.writeHead(404); return res.end(); }
  try {
    const data = await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)] ?? 'application/octet-stream','Cache-Control':'no-cache'});
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin = 'http://127.0.0.1:'+server.address().port;
const scopeExpected = origin+prefix;
const controlled = p => p.waitForFunction(() => !!navigator.serviceWorker.controller,{timeout:35000});
const hasRendered = p => p.waitForFunction(() => window.__qaDraws > 20,{timeout:30000});
const cacheNames = p => p.evaluate(async ()=>(await caches.keys()).filter(k=>k.startsWith('north-drive-pwa:')));
let browser;
async function setupGamePage() {
  const page = await browser.newPage();
  await page.setCacheEnabled(false);
  await page.setViewport({width:740,height:390,deviceScaleFactor:1,hasTouch:true,isMobile:true,isLandscape:true});
  await page.evaluateOnNewDocument(() => {
    window.__qaDraws = 0;
    for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
      const current = WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name] = function(...args) {
        window.__qaDraws++;
        return current.apply(this,args);
      };
    }
  });
  return page;
}
try {
  browser = await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
  const page = await setupGamePage();
  const err = [];
  page.on('pageerror', e => err.push(e.message));
  const htmlA = await page.goto(scopeExpected,{waitUntil:'domcontentloaded'});
  assert.equal(htmlA?.status(),200);
  const htmlABody = await htmlA.text();
  await page.waitForSelector('#start',{visible:true});
  await controlled(page);
  await hasRendered(page);
  const details = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const link = document.querySelector('link[rel=manifest]');
    const data = await (await fetch(link.href)).json();
    const cacheNames = (await caches.keys()).filter(k=>k.startsWith('north-drive-pwa:'));
    const cache = await caches.open(cacheNames.at(0));
    const entries = (await cache.keys()).map(x=>x.url);
    return {
      scope:reg.scope,
      worker:navigator.serviceWorker.controller.scriptURL,
      webApp:{start:new URL(data.start_url,link.href).href,scope:new URL(data.scope,link.href).href,display:data.display,icons:data.icons.map(i=>({...i,src:new URL(i.src,link.href).href}))},
      entries
    };
  });
  assert.equal(details.scope,scopeExpected);
  assert.equal(details.worker,scopeExpected+'sw.js');
  assert.equal(details.webApp.start,scopeExpected);
  assert.equal(details.webApp.scope,scopeExpected);
  assert.equal(details.webApp.display,'standalone');
  assert.ok(details.entries.some(s=>s.match(/\/(?:index\.html)?$/)));
  assert.ok(details.entries.some(s=>s.match(/\/assets\/.*\.js$/)) && details.entries.some(s=>s.match(/\/assets\/.*\.css$/)));
  for (const size of [192,512]) {
    const icon = details.webApp.icons.find(i=>i.sizes.toLowerCase().split(/\s+/).includes(size+'x'+size));
    assert.ok(icon,'manifest covers '+size+'px');
    const actual = await page.evaluate(async url => {
      const image = new Image(); image.src=url; await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, icon.src);
    assert.deepEqual(actual,[size,size],'icon natural dimensions match manifest');
  }
  assert.ok(details.entries.every(url=>url.startsWith(scopeExpected)));
  const old = await cacheNames(page);
  assert.equal(old.length,1);
  console.log('installed and active',details);

  offline = true;
  const cachedHome = await page.reload({waitUntil:'domcontentloaded',timeout:30000});
  assert.equal(cachedHome?.status(),200);
  assert.equal(await cachedHome.text(),htmlABody);
  await controlled(page);
  await hasRendered(page);
  await page.tap('#start');
  assert.equal(await page.$eval('#drive',e=>e.dataset.state),'driving');
  const accelerator=await page.waitForSelector('[data-input=throttle]',{visible:true});
  const center=await accelerator.clickablePoint();
  const input=await page.createCDPSession();
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:center.x,y:center.y,id:1}]});
  await page.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>=5,{timeout:25000,polling:150});
  await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.deepEqual(err,[]);
  console.log('offline reload and real gas input passed, origin had no responses');
  offline = false;

  if (next) {
    const probe = await browser.newPage();
    await probe.goto(origin+'/outside-probe/',{waitUntil:'domcontentloaded'});
    assert.equal(await probe.evaluate(()=>navigator.serviceWorker.controller),null);
    activeDir=resolve(next);
    await probe.evaluate(async scope=>{const r=await navigator.serviceWorker.getRegistration(scope);await r.update();},scopeExpected);
    await probe.waitForFunction(async scope=>Boolean((await navigator.serviceWorker.getRegistration(scope))?.waiting),{timeout:35000},scopeExpected);
    const during=await cacheNames(probe);
    assert.equal(during.length,2,'waiting worker precaches a separate version');
    assert.ok(during.includes(old[0]),'older worker keeps its cache while its game tab stays open');
    assert.equal(await page.$eval('#drive',e=>e.dataset.state),'driving','update does not reload the running game');
    const current=during.find(k=>!old.includes(k));
    await page.close();
    await probe.waitForFunction(async (scope,key)=>{
      const r=await navigator.serviceWorker.getRegistration(scope);
      const keys=(await caches.keys()).filter(k=>k.startsWith('north-drive-pwa:'));
      return r?.active?.state==='activated' && !r.waiting && keys.length===1 && keys[0]===key;
    },{timeout:35000},scopeExpected,current);
    const updated=await setupGamePage();
    await updated.goto(scopeExpected,{waitUntil:'domcontentloaded'});
    await controlled(updated);
    await hasRendered(updated);
    offline=true;
    const newOffline=await updated.reload({waitUntil:'domcontentloaded',timeout:30000});
    assert.equal(newOffline.status(),200);
    const expected=await readFile(resolve(next,'index.html'),'utf8');
    assert.equal(await newOffline.text(),expected,'new worker serves exactly the new shell offline');
    await hasRendered(updated);
    console.log('waiting update, clean activation, and new-version offline reload passed',current);
  }
  console.log('NORTH DRIVE PWA smoke passed');
} finally {
  if(browser) await browser.close();
  server.closeAllConnections();
  await new Promise(r=>server.close(r));
}
