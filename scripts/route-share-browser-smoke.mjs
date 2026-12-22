/*
 Test the compiled game under /north-drive/ (Vite preview or a static server).
 QA_DEPS=/tmp/nd-qa-tools node scripts/route-share-browser-smoke.mjs http://127.0.0.1:4173/north-drive/
 Run QA_PHASE=desktop QA_NATIVE_CLIPBOARD=1 to test the real Chromium
 clipboard in isolation; QA_PHASE=mobile tests refusal and manual selection.
*/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const rq=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(rq.resolve(n)).href)).default;
const [p,c]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const root=new URL(process.argv[2]??'http://127.0.0.1:4173/north-drive/');
const nativeClipboard=process.env.QA_NATIVE_CLIPBOARD==='1';
const phase=process.env.QA_PHASE??'all';
const dryLink=new URL('#nd-route=1&map=summer&fog=1',root).href;
const trace=label=>{if(process.env.QA_TRACE)console.log(label);};
const browser=await p.launch({executablePath:await c.executablePath(),
 args:[...c.args,'--enable-unsafe-swiftshader'],protocolTimeout:100000});
const status=page=>page.$eval('#route-share-status',e=>e.textContent);
const link=page=>page.$eval('#route-share-link',e=>e.value);
const selected=page=>page.$eval('#season-select',e=>e.value);
const drive=page=>page.$eval('#drive',e=>({...e.dataset}));
const prefsKey='north-drive.preferences.v1';
const keys=['north-drive.map.v1','north-drive.winter-light.v1','north-drive.map.winter-snow',
 'north-drive.map.summer-rain','north-drive.time-of-day.v1','north-drive.time-cycle.v1',prefsKey];
const storage=page=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),keys);

async function setup(page,profile){
 const touch=profile!=='desktop',height=touch?568:480,width=touch?320:800,errors=[];
 await page.setViewport({width,height,hasTouch:touch,isMobile:touch,isLandscape:width>height,deviceScaleFactor:1});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 page.on('pageerror',e=>errors.push(String(e)));
 const press=async sel=>{
   await page.waitForSelector(sel,{visible:true,timeout:25000});
   return touch?page.tap(sel):page.click(sel);
 };
 return {press,errors};
}
try{
 if(phase!=='mobile'){
 if(nativeClipboard)await browser.defaultBrowserContext().overridePermissions(root.origin,['clipboard-read','clipboard-sanitized-write']);
 const sender=await browser.newPage(), desktop=await setup(sender,'desktop');
 await sender.evaluateOnNewDocument(({k,native})=>{
  localStorage.setItem(k,JSON.stringify({quality:'low'}));
  const clip=navigator.clipboard,write=native?clip.writeText.bind(clip):async()=>{};
  const clipboard={writeText(value){window.qaCopiedLink=value;return write(value);}};
  Object.defineProperty(navigator,'clipboard',{value:clipboard});
 },{k:prefsKey,native:nativeClipboard});
 const home=new URL(root);home.search='?preview=temporary';home.hash='nd-route=2&map=summer&fog=1';
 assert.equal((await sender.goto(home.href,{waitUntil:'domcontentloaded'})).status(),200);
 assert.equal(await sender.$eval('#route-incoming',e=>e.hidden),true);
 await sender.select('#season-select','summer');
 await desktop.press('#menu-settings');await desktop.press('#setting-dry-fog');await desktop.press('#settings-close');
 assert.equal((await drive(sender)).dryFog,'true');
 await desktop.press('#menu-share-route');
 assert.equal(await link(sender),dryLink);
 assert.match(await sender.$eval('#route-share-title',e=>e.textContent),/Русская глубинка · туман/);
 trace('desktop route dialog opened');await desktop.press('#route-share-copy');
 await sender.waitForFunction(()=>document.querySelector('#route-share-status').textContent,
  {timeout:12000,polling:150});
 assert.equal(await status(sender),'Ссылка скопирована.');
 assert.equal(await sender.evaluate(()=>window.qaCopiedLink),dryLink);trace('desktop copy callback verified');
 await desktop.press('#route-share-close');await desktop.press('#start');await desktop.press('#pause');
 await desktop.press('#pause-settings');await desktop.press('#setting-summer-rain');await desktop.press('#settings-close');
 assert.equal((await drive(sender)).dryFog,'false');
 await desktop.press('#pause-share-route');
 const rainLink=await link(sender);
 assert.equal(rainLink,new URL('#nd-route=1&map=summer-rain&fog=0',root).href);
 await sender.keyboard.press('Escape');
 await sender.waitForFunction(()=>!document.querySelector('#route-share-dialog').open,{timeout:10000,polling:150});
 assert.equal((await drive(sender)).state,'paused');
 assert.deepEqual(desktop.errors,[]);
 console.log(JSON.stringify({profile:'desktop',clipboard:nativeClipboard?'native write fulfilled':'controlled success callback',dryLink,rainLink,escLeavesPaused:true}));
 }

 if(phase!=='desktop'){
 const receiver=await browser.newPage(), phone=await setup(receiver,'phone');
 await receiver.evaluateOnNewDocument(k=>{
  if(!sessionStorage.getItem('qa-received')){
   sessionStorage.setItem('qa-received','yes');
   localStorage.setItem(k,JSON.stringify({quality:'low',dryFog:false,volume:32}));
   localStorage.setItem('north-drive.map.v1','winter');
   localStorage.setItem('north-drive.winter-light.v1','dusk');
   localStorage.setItem('north-drive.map.winter-snow','1');
   localStorage.setItem('north-drive.map.summer-rain','0');
   localStorage.setItem('north-drive.time-of-day.v1','585');
   localStorage.setItem('north-drive.time-cycle.v1','0');
  }
  window.qaClipboardWrites=0;window.qaSystemShares=[];
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{
   ++window.qaClipboardWrites;throw new DOMException('Denied by fixture','NotAllowedError');
  }}});
  Object.defineProperty(navigator,'canShare',{value:()=>true});
  Object.defineProperty(navigator,'share',{value:async data=>{
   window.qaSystemShares.push(data);throw new DOMException('Canceled by fixture','AbortError');
  }});
 },prefsKey);
 assert.equal((await receiver.goto(dryLink,{waitUntil:'domcontentloaded'})).status(),200);
 await receiver.waitForSelector('#route-accept',{visible:true,timeout:20000});
 assert.equal(await selected(receiver),'winter-snow','received link does not change until consent');
 assert.equal((await drive(receiver)).dryFog,'false');
 const prior=await storage(receiver);trace('mobile invitation did not change saved route');
 await phone.press('#route-accept');
 assert.equal(await receiver.$eval('#route-incoming',e=>e.hidden),true);
 assert.equal(await selected(receiver),'summer');
 assert.equal((await drive(receiver)).dryFog,'true');
 assert.deepEqual(await storage(receiver),prior,'applying an invitation writes no route or time preferences');
 await phone.press('#menu-share-route');
 assert.equal(await link(receiver),dryLink,'the newly selected route reshared identically');
 assert.deepEqual(await receiver.evaluate(()=>window.qaSystemShares),[],'opening share never contacts the user share sheet');
 await phone.press('#route-share-copy');
 await receiver.waitForFunction(()=>document.querySelector('#route-share-status').textContent.includes('вручную'),
  {timeout:10000,polling:150});
 assert.deepEqual(await receiver.$eval('#route-share-link',e=>[e.readOnly,e.selectionStart,e.selectionEnd]),
  [true,0,dryLink.length]);
 assert.equal(await receiver.evaluate(()=>window.qaClipboardWrites),1);
 await phone.press('#route-share-system');
 assert.equal(await receiver.evaluate(()=>window.qaSystemShares[0].url),dryLink,'native UI request gets only validated URL after tap');
 await phone.press('#route-share-close');
 await phone.press('#start');
 assert.equal((await drive(receiver)).state,'driving');
 assert.equal((await drive(receiver)).dryFog,'true');
 assert.deepEqual(await storage(receiver),prior);
 await receiver.reload({waitUntil:'domcontentloaded'});
 await receiver.waitForSelector('#route-accept',{visible:true,timeout:20000});
 assert.equal(await selected(receiver),'winter-snow','refresh restored recipient preferences');
 assert.deepEqual(await storage(receiver),prior);
 assert.deepEqual(phone.errors,[]);
 console.log(JSON.stringify({profile:'phone320x568',manualCopy:true,nativeShareAPI:'stubbed user gesture',sameShare:true,unchangedAfterReload:true}));
 }
}finally{await browser.close();}
