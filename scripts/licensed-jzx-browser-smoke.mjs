import {resolve} from 'node:path';import {mkdir,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {pathToFileURL} from 'node:url';
const requireQA=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
// Serve dist over localhost/HTTPS. Uses a fresh profile for each path.
const [base='http://127.0.0.1:5189/',dir='/tmp/nd-licensed-jzx-shots']=process.argv.slice(2);await mkdir(dir,{recursive:true});
const b=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const log=[];
try{
 for(const profile of (process.env.PROFILE?[process.env.PROFILE]:['desktop','mobile','fallback','missing'])){
 const context=await b.createBrowserContext();const page=await context.newPage();const phone=profile==='mobile',failed=profile==='fallback'||profile==='missing';
 await page.setViewport({width:phone?740:1100,height:phone?390:640,deviceScaleFactor:1,hasTouch:phone,isMobile:phone,isLandscape:true});
 const errors=[],assetRequests=[],external=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(r.url().includes('.glb'))assetRequests.push(r.url());if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(base).origin)external.push(r.url());});
 if(failed){await page.setBypassServiceWorker(true);await page.setRequestInterception(true);page.on('request',r=>r.url().includes('.glb')?r.respond({status:profile==='missing'?404:200,body:'invalid GLB',contentType:'model/gltf-binary'}):r.continue());}
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#menu-garage',{visible:true});
 const tap=(q)=>phone?page.tap(q):page.click(q);
 await tap('#menu-garage');await page.waitForSelector('#garage-color',{visible:true});
 assert.equal(await page.$eval('#garage-body-row',e=>e.hidden),true);
 await tap('[data-vehicle="jzx100"]');await page.select('#garage-color','silver');assert.equal(await page.$eval('#garage-body-style',e=>e.value),'studio');
 assert.equal(assetRequests.length,0);
 const wait=(x)=>page.waitForFunction(t=>document.querySelector('#garage-panel').dataset.body===t,{timeout:16000},x);
 await wait('studio');await page.screenshot({path:resolve(dir,profile+'-before.png')});
 await page.select('#garage-body-style','guest');await wait(failed?'fallback':'guest');
 await page.screenshot({path:resolve(dir,profile+'-guest.png')});
 assert.equal(await page.$eval('#garage-body-credit',e=>e.hidden),false);
 if(failed){await tap('#garage-start');await page.waitForSelector('#pause',{visible:true});assert.equal(await page.$eval('#drive',e=>e.dataset.state),'driving');assert.deepEqual(errors,[]);log.push({profile,errors,playable:true});await context.close(); continue;}
 await page.select('#garage-wheel-style','mesh');await page.select('#garage-color','ruby');await tap('#garage-lights');
 await page.screenshot({path:resolve(dir,profile+'-custom.png')});
 await page.select('#garage-body-style','studio');await wait('studio');await page.select('#garage-body-style','guest');await wait('guest');assert.equal(assetRequests.length,1);
 await tap('#garage-start');await page.waitForSelector('#pause',{visible:true});if(phone){const cdp=await page.createCDPSession();const pos=await (await page.$('[data-input=throttle]')).clickablePoint();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...pos,id:1}]});await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=10,{timeout:30000});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}else{await page.keyboard.down('w');await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=10,{timeout:30000});await page.keyboard.up('w');}
 const kph=await page.$eval('#speed',e=>+e.textContent);await page.screenshot({path:resolve(dir,profile+'-chase.png')});
 await tap('#camera');await page.waitForFunction(()=>document.querySelector('#camera')?.dataset.view==='cockpit');await tap('#camera');
 await page.reload({waitUntil:'domcontentloaded'});await tap('#menu-garage');await wait('guest');
 const choice=await page.$eval('#garage-body-style',e=>e.value);assert.equal(choice,'guest');
 const sw=await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();const names=await caches.keys(),hits=[];for(const k of names){const cache=await caches.open(k);const reqs=await cache.keys();for(const r of reqs)if(r.url.endsWith('.glb'))hits.push(r.url);}return {active:!!reg?.active,models:hits};});
 assert.ok(sw.active && sw.models.length===1,'first selected optional asset cached once');
 log.push({profile,kph,choice,sw,assetRequests,errors,external});assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 if(profile==='desktop'){
   await page.setOfflineMode(true);await page.reload({waitUntil:'domcontentloaded'});await tap('#menu-garage');await wait('guest');
 }
 await context.close();console.log(profile,'passed');
 }
} finally{await writeFile(resolve(dir,'report.json'),JSON.stringify(log,null,2));await b.close();}
