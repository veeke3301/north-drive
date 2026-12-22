// QA_DEPS=/tmp/nd-qa-tools [QA_SCREENSHOTS=/tmp/hud] node scripts/hud-visibility-smoke.mjs http://localhost:4173/ short|landscape|desktop
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir} from 'node:fs/promises';
const req=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(req.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=process.argv[2]||'http://127.0.0.1:4173/',mode=process.argv[3]||'short',out=process.env.QA_SCREENSHOTS;
const sizes={short:[568,260],landscape:[740,390],desktop:[1024,640]};assert.ok(Object.hasOwn(sizes,mode));
const [w,h]=sizes[mode],mobile=mode!=='desktop',btn=a=>'[data-input="'+a+'"]';
if(out)await mkdir(out,{recursive:true});
const b=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const page=await b.newPage(),error=[];page.setDefaultNavigationTimeout(150000);page.on('pageerror',e=>error.push(e.message));
try{
 const client=await page.createCDPSession();await page.setViewport({width:w,height:h,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,isLandscape:true});
 if(mobile)await client.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:30,right:35}});
 await page.evaluateOnNewDocument(()=>{
   const k='north-drive.preferences.v1';
   if(!localStorage.getItem(k)){localStorage.setItem(k,JSON.stringify({quality:'balanced',reducedMotion:true,rearViewMirror:true,transmission:'manual'}));localStorage.setItem('north-drive.camera','cockpit');}
   window.qaContacts=[];document.addEventListener('pointerdown',e=>qaContacts.push({id:e.pointerId,k:e.target.closest('button')?.dataset.input,trusted:e.isTrusted,type:e.pointerType}),true);
 });
 const wait=(f,...a)=>page.waitForFunction(f,{timeout:85000,polling:50},...a);
 const state=s=>wait(k=>document.querySelector('#drive').dataset.state===k,s);
 const shown=async(sel)=>page.$eval(sel,e=>e.checkVisibility({visibilityProperty:true}));
 const pos=async(sel)=>{await page.$eval(sel,e=>e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));return page.$eval(sel,e=>{
   const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   return {x,y,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(x,y))};});};
 const tap=async(sel)=>{const a=await pos(sel);assert.ok(a.hit,sel+' '+JSON.stringify(a));if(mobile)await page.touchscreen.tap(a.x,a.y);else await page.mouse.click(a.x,a.y);};
 const snap=async key=>{if(out)await page.screenshot({path:resolve(out,mode+'-'+key+'.png')});};
 const settings=async(from)=>{if(from==='pause')await tap('#pause');await tap('#'+from+'-settings');await state('settings');await tap('#tab-camera');};
 const enter=async(from)=>{await tap('#settings-close');await state(from==='pause'?'paused':'menu');await tap(from==='pause'?'#resume':'#start');await state('driving');};
 const bits=async()=>[await shown('.journey'),await shown('#speed')];
 await page.goto(url,{waitUntil:'domcontentloaded'});await state('menu');await settings('menu');await tap('#setting-show-journey');await enter('menu');assert.deepEqual(await bits(),[false,true]);
 await settings('pause');await tap('#setting-show-journey');await tap('#setting-show-instruments');await enter('pause');
 assert.deepEqual(await bits(),[true,false]);await tap('[data-turn-signal=hazard]');await wait(()=>document.querySelector('[data-turn-signal=hazard]').getAttribute('aria-pressed')==='true');
 await page.reload({waitUntil:'domcontentloaded'});await state('menu');await settings('menu');
 assert.deepEqual(await page.$$eval('[data-pref=showJourney],[data-pref=showInstruments]',es=>es.map(e=>e.checked)),[true,false]);
 await snap('settings');await enter('menu');assert.deepEqual(await bits(),[true,false]);
 if(mobile){
   await tap('#pause');await tap('#hud-minimal');await state('driving');assert.deepEqual(await bits(),[false,false]);
   for(const s of ['#pause','#hud-restore',btn('right'),btn('throttle'),btn('brake'),btn('handbrake')]){const a=await pos(s);assert.ok(a.hit&&a.w>=44&&a.h>=44&&a.x-a.w/2>=30&&a.x+a.w/2<=w-35&&a.y+a.h/2<=h-21,s+' '+JSON.stringify(a));}
   assert.equal(await shown('#camera'),false);assert.equal(await shown('[data-turn-signal=hazard]'),false);
   const contacts=[];for(const [i,k] of ['right','throttle'].entries()){const {x,y}=await pos(btn(k));contacts.push({x,y,id:i+1});}
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:contacts});
   await wait(()=>['right','throttle'].every(k=>document.querySelector('[data-input="'+k+'"]').classList.contains('active'))&&Number(document.querySelector('#speed').textContent)>0);
   const held=await page.evaluate(()=>qaContacts.slice(-2));assert.equal(new Set(held.map(e=>e.id)).size,2);assert.ok(held.every(e=>e.trusted&&e.type==='touch'));
   await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await snap('minimal');
   await tap('#hud-restore');assert.deepEqual(await bits(),[true,false]);assert.equal(await shown('#camera'),true);assert.equal(await shown('#hud-restore'),false);
   await tap('#pause');await tap('#hud-minimal');await tap('#pause');await state('paused');await tap('#resume');await state('driving');assert.deepEqual(await bits(),[true,false]);
 }else{
   // Keyboard-only headless Chrome has no hover; the existing game omits its
   // desktop hints even before H. Compare the restored state with that baseline.
   assert.equal(await page.evaluate(()=>navigator.maxTouchPoints),0);
   const defaultHints=await shown('#hints');assert.equal(await shown('#pause'),true);
   await page.keyboard.press('h');assert.deepEqual(await bits(),[false,false]);assert.equal(await shown('#hints'),false);assert.equal(await shown('#pause'),false);
   await page.keyboard.press('h');assert.deepEqual(await bits(),[true,false]);assert.equal(await shown('#hints'),defaultHints);assert.equal(await shown('#pause'),true);
   await page.keyboard.press('h');await page.keyboard.press('Escape');await state('paused');await page.keyboard.press('Escape');await state('driving');assert.deepEqual(await bits(),[true,false]);
 }
 await settings('pause');await tap('#settings-reset');await enter('pause');assert.deepEqual(await bits(),[true,true]);await snap('restored');
 assert.deepEqual(error,[]);console.log(JSON.stringify({profile:mode,viewport:[w,h],independentPreferences:true,persistence:true,signals:true,restored:true,pause:true,desktopH:!mobile,mobileTrustedMultiTouch:mobile,errors:error}));
}finally{await b.close()}
