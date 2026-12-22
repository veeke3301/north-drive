/** Browser test for the production worker. npm run build first. Install test tools separately:
 * npm install --prefix /tmp/nd-qa-tools --no-audit puppeteer-core @sparticuz/chromium
 * QA_DEPS=/tmp/nd-qa-tools node scripts/pwa-worker-smoke.mjs
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
const bind = createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const [puppeteer, chromium] = await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(async name=>(await import(pathToFileURL(bind.resolve(name)).href)).default));
const root=resolve('dist');
const originalHtml=await readFile(resolve(root,'index.html'),'utf8');
const originalWorker=await readFile(resolve(root,'sw.js'),'utf8');
const html2=originalHtml.replace('</head>','<meta name="pwa-smoke-release" content="2">\n</head>');
assert.notEqual(originalHtml,html2);
const worker2=originalWorker.replace(/(const VERSION = )"[^"]+";/, '$1"'+createHash('sha256').update(html2).digest('hex').slice(0,20)+'";');
assert.notEqual(originalWorker,worker2);
let version=1, online=true;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=createServer(async (req,res)=>{
 if(!online){req.socket.destroy();return;}
 try {
  const name=new URL(req.url,'http://127.0.0.1').pathname;
  if(name==='/pwa-activation-probe/'){res.writeHead(200,{'Content-Type':'text/html'}).end('<title>QA outside worker scope</title>');return;}
  if(!name.startsWith('/north-drive/')){res.writeHead(404).end();return;}
  const path=resolve(root,name.slice('/north-drive/'.length)||'index.html');
  if(!path.startsWith(root+sep)){res.writeHead(404).end();return;}
  const extension=path.slice(path.lastIndexOf('.'));
  const content=path.endsWith('/index.html') ? (version===1 ? originalHtml : html2)
    : path.endsWith('/sw.js') ? (version===1 ? originalWorker : worker2) : await readFile(path);
  res.writeHead(200,{'Content-Type':types[extension]??'application/octet-stream','Cache-Control':'no-store'}).end(content);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/north-drive/';
let browser;
try {
 browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
 let page=await browser.newPage();
 await page.setViewport({width:667,height:375,hasTouch:true,isMobile:true,isLandscape:true,deviceScaleFactor:1});
 await page.evaluateOnNewDocument(origin=>{
  if(location.origin===origin&&window.top===window&&!localStorage.getItem('north-drive.preferences.v1'))
   localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',reducedMotion:true}));
 },new URL(url).origin);
 await page.goto(url,{waitUntil:'domcontentloaded'});
 // Register directly to validate the production worker independently of UI binding.
 await page.evaluate(async () => {await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;});
 await page.waitForFunction(()=>navigator.serviceWorker.controller);
 const keys=()=>page.evaluate(()=>caches.keys());
 const first=await keys();
 assert.equal(first.length,1);
 assert.ok(first[0].startsWith('north-drive-pwa:'+url+':'));
 const entries=await page.evaluate(async()=> {
  const [key]=await caches.keys();
  return (await (await caches.open(key)).keys()).map(r=>new URL(r.url).pathname);
 });
 assert.ok(entries.includes('/north-drive/pwa/icon-512.png'));
 assert.ok(entries.includes('/north-drive/index.html'));
 assert.ok(entries.some(url=>/\/assets\/index-.*\.js$/.test(url)));
 online=false;
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForSelector('#start',{visible:true});
 await page.waitForFunction(()=>document.querySelector('#drive').dataset.state!=='unsupported');
 online=true;
 version=2;
 await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
 await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
 const beforeReload=await page.$('meta[name="pwa-smoke-release"]');
 assert.equal(beforeReload,null,'waiting worker does not reload an open page');
 await page.reload({waitUntil:'domcontentloaded'});
 assert.equal(await page.$('meta[name="pwa-smoke-release"][content="2"]'),null,'online reload retains the active worker’s shell');
 // Use a separate same-origin observer outside the worker scope. Navigating
 // the old game tab away could keep it alive in the back-forward cache.
 const observer=await browser.newPage();
 await observer.goto(new URL('../pwa-activation-probe/',url).href);
 await page.close();
 await observer.waitForFunction(async first=> {
  const current=(await caches.keys()).filter(k=>k.startsWith('north-drive-pwa:'));
  return current.length===1 && current[0]!==first;
 },{},first[0]);
 page=observer;
 await page.goto(url,{waitUntil:'domcontentloaded'});
 online=false;
 await page.reload({waitUntil:'domcontentloaded'});
 assert.ok(await page.$('meta[name="pwa-smoke-release"][content="2"]'),'new release is the offline fallback after activation');
 console.log('PWA worker: subpath, complete shell cache, offline, atomic update, online shell version pinning, and offline v2 passed.');
} finally {
 await browser?.close();
 server.close();
}
