/*
 Real keydown/keyup and real window focus loss in Chromium, served by Vite DEV.
 QA_DEPS=/tmp/nd-qa-tools node scripts/drive-keys-browser-smoke.mjs http://127.0.0.1:5173/
*/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const rq=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(rq.resolve(n)).href)).default;
const [p,c]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=new URL(process.argv[2]??'http://127.0.0.1:5173/');
const browser=await p.launch({executablePath:await c.executablePath(),
 args:[...c.args,'--enable-unsafe-swiftshader'],protocolTimeout:100000});
const assignment={throttle:'j',brake:'k',left:'u',right:'i',handbrake:'o'};
const defaults=['W','S','A','D','Пробел'],changed=['J','K','U','I','O'];
try{
 const page=await browser.newPage(),errors=[];
 await page.setViewport({width:820,height:550,deviceScaleFactor:1});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 page.on('pageerror',e=>errors.push(String(e)));
 await page.evaluateOnNewDocument(()=>{
   const key='north-drive.preferences.v1';
   if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify({quality:'low'}));
   window.keyQaEvents=[];
   for(const type of ['keydown','keyup','blur'])window.addEventListener(type,e=>{
     if(e.isTrusted)window.keyQaEvents.push({type,code:e.code,repeat:e.repeat});
   },true);
 });
 await page.setRequestInterception(true);
 page.on('request',async r=>{
  const u=new URL(r.url());
  if(u.origin===url.origin&&u.pathname.endsWith('/src/main.js')){
   try{
    const response=await fetch(u),s=await response.text(),marker='syncView();applyPreferences();';
    assert.ok(response.ok&&s.includes(marker));
    return r.respond({status:200,contentType:'text/javascript',body:s.replace(marker,
     'window.qaDriving=()=>({input:input(),held:[...held],state,camera,headlights:ui.headlights.dataset.mode});'+marker)});
   }catch(e){errors.push(String(e));return r.abort();}
  }
  return r.continue();
 });
 const click=async selector=>{
  await page.waitForSelector(selector,{visible:true,timeout:25000});await page.click(selector);
 };
 const open=async trigger=>{
  await click(trigger);await click('#tab-controls');
  if(!await page.$eval('#drive-keys',e=>e.open))await click('#drive-keys summary');
 };
 const keyButton=a=>'[data-drive-bind="'+a+'"]';
 const labels=()=>page.$$eval('[data-drive-bind] kbd',es=>es.map(e=>e.textContent));
 const status=()=>page.$eval('#keybind-status',e=>e.textContent);
 const paused=()=>page.waitForFunction(()=>window.qaDriving?.().state==='paused',{timeout:20000,polling:150});
 const read=()=>page.evaluate(()=>window.qaDriving());
 const clean=async()=>{
  const d=await read();
  assert.deepEqual(d.held,[]);
  for(const name of ['throttle','brake','steer','handbrake'])assert.ok(!d.input[name],name);
 };
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await open('#menu-settings');assert.deepEqual(await labels(),defaults);
 await click(keyButton('throttle'));await page.keyboard.press('c');assert.match(await status(),/используется игрой/);
 await page.keyboard.press('l');assert.match(await status(),/используется игрой/);
 await page.keyboard.press('ArrowDown');assert.match(await status(),/используется игрой/);
 await page.keyboard.down('Shift');await page.keyboard.press('j');await page.keyboard.up('Shift');assert.match(await status(),/без Ctrl/);
 await page.keyboard.press('Escape');assert.match(await status(),/отменено/);
 assert.equal(await page.$eval('#settings-dialog',e=>e.open),true);
 assert.deepEqual(await labels(),defaults);
 for(const [action,nativeKey] of Object.entries(assignment)){
  await click(keyButton(action));
  if(action==='brake'){
   await page.keyboard.press('j');assert.match(await status(),/Газ/);
   await page.keyboard.press('Tab');assert.equal(await page.$eval(keyButton(action),b=>b.getAttribute('aria-pressed')),'false');
   await click(keyButton(action));
  }
  await page.keyboard.press(nativeKey);
 }
 assert.deepEqual(await labels(),changed);await clean();
 if(process.env.QA_SCREENSHOTS)
  await page.screenshot({path:resolve(process.env.QA_SCREENSHOTS,'keyboard-rebinding.png')});
 await click('#settings-close');await page.reload({waitUntil:'domcontentloaded'});
 await open('#menu-settings');assert.deepEqual(await labels(),changed);
 await click('#settings-close');await click('#start');await clean();
 assert.deepEqual(await page.$$eval('[data-drive-hint]',h=>Object.fromEntries(h.map(e=>[e.dataset.driveHint,e.textContent]))),
  {throttle:'J',brake:'K',left:'U',right:'I',handbrake:'O'});
 const before=await read();
 await page.keyboard.press('c');await page.keyboard.press('l');
 const later=await read();assert.notEqual(later.camera,before.camera);assert.notEqual(later.headlights,before.headlights);
 for(const [nativeKey,value] of [['j',{throttle:1}],['k',{brake:1}],['u',{steer:-1}],['i',{steer:1}],['o',{handbrake:true}]]){
  await page.keyboard.down(nativeKey);
  const {input,held}=await read();
  for(const [action,v] of Object.entries(value))assert.equal(input[action],v);
  assert.deepEqual(held,['Key'+nativeKey.toUpperCase()]);
  await page.keyboard.up(nativeKey);await clean();
 }
 await page.keyboard.down('w');await clean();await page.keyboard.up('w');
 await page.keyboard.down('ArrowUp');assert.equal((await read()).input.throttle,1);await page.keyboard.up('ArrowUp');await clean();
 await page.keyboard.down('j');await page.keyboard.down('u');
 assert.equal((await read()).input.throttle,1);assert.equal((await read()).input.steer,-1);
 await page.keyboard.press('Escape');await paused();await clean();
 await page.keyboard.press('Escape');await page.keyboard.down('j');await page.keyboard.down('u');await clean();
 await page.keyboard.up('j');await page.keyboard.up('u');
 await page.keyboard.down('j');assert.equal((await read()).input.throttle,1);
 await page.evaluate(()=>{
  const f=document.createElement('iframe');f.id='qa-key-focus';
  f.style.cssText='position:fixed;left:8px;top:8px;width:60px;height:40px;z-index:10000';
  f.srcdoc='<input aria-label="temporary focus target" style="width:45px">';document.body.append(f);
 });
 const child=await(await page.waitForSelector('#qa-key-focus')).contentFrame();
 await child.waitForSelector('input');await child.click('input');await paused();await clean();
 await page.keyboard.up('j');
 const native=await page.evaluate(()=>window.keyQaEvents);
 for(const key of Object.values(assignment)){
  const code='Key'+key.toUpperCase();
  assert.ok(native.some(e=>e.type==='keydown'&&e.code===code),code+' native down');
  assert.ok(native.some(e=>e.type==='keyup'&&e.code===code),code+' native up');
 }
 assert.ok(native.some(e=>e.type==='blur'));assert.ok(native.some(e=>e.repeat));
 await page.evaluate(()=>document.querySelector('#qa-key-focus').remove());
 await open('#pause-settings');await click('#keybind-reset');assert.deepEqual(await labels(),defaults);
 await click('#settings-close');await click('#resume');await clean();
 await page.keyboard.down('w');assert.equal((await read()).input.throttle,1);await page.keyboard.up('w');await clean();
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({assigned:assignment,native:true,shortcuts:['C','L','Escape','ArrowUp'],cleared:['key up','Escape','trusted window blur'],restored:true,persisted:true}));
}finally{await browser.close();}
