// Dev target only, from real controls to actual physics step arguments.
// QA_DEPS=/path/to/qa-tools QA_SCREENSHOTS=/tmp/stability node scripts/stability-browser-smoke.mjs http://127.0.0.1:5173/ desktop
// 'touch' runs gas, steering and handbrake simultaneously on a 740×390 emulated phone.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const [url,mode='desktop']=process.argv.slice(2),mobile=mode==='touch';
assert.ok(['desktop','touch'].includes(mode));assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname));
const req=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(req.resolve(n)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const out=process.env.QA_SCREENSHOTS;if(out)await mkdir(out,{recursive:true});
const b=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const p=await b.newPage(),errors=[];p.setDefaultTimeout(75000);p.on('pageerror',e=>errors.push(e.message));
const client=await p.createCDPSession();
await p.setViewport({width:mobile?740:960,height:mobile?390:530,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
const el=id=>p.waitForSelector(id,{visible:true}),tap=async s=>{const e=await el(s);return mobile?e.tap():e.click();};
const wait=(f,...args)=>p.waitForFunction(f,{timeout:75000,polling:150},...args);
const state=async s=>{await wait(v=>document.querySelector('#drive').dataset.state===v,s);if(process.env.QA_TRACE==='1')console.error('state',s);};
const snap=()=>p.evaluate(()=>window.qaStability());
const config=async(context)=>{await tap('#'+context+'-settings');await state('settings');await tap('#tab-controls');};
const close=async(s)=>{await tap('#settings-close');await state(s);};
const pause=async()=>{await tap('#pause');await state('paused');};
const resume=async()=>{await tap('#resume');await state('driving');};
const touch=(type,touchPoints=[])=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
const position=async(input,id)=>({...await(await el('[data-input="'+input+'"]')).clickablePoint(),id});
const gameTime=t=>wait(time=>window.qaStability().car.time>=time,t);
const shot=async label=>{if(out)await p.screenshot({path:resolve(out,mode+'-'+label+'.png')});};
await p.evaluateOnNewDocument(()=>{
 if(localStorage.getItem('north-drive.preferences.v1')===null)
   localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',reducedMotion:true}));
 window.qaTrusted=[];
 document.addEventListener('pointerdown',e=>{
   const label=e.target?.closest?.('[data-input],#setting-stability-assist');
   if(label&&e.isTrusted)window.qaTrusted.push(label.dataset.input??'stability');
 },true);
});
await p.setRequestInterception(true);
p.on('request',async request=>{
 if(new URL(request.url()).pathname!=='/src/main.js')return request.continue();
 try{
   const r=await fetch(request.url()),original=await r.text();
   const s=original.replace('stepCar(car,a,STEP,routeRoad(car.s));','qaPhysicsInput={...a};stepCar(car,a,STEP,routeRoad(car.s));');
   assert.notEqual(s,original);
   const extra=`
   let qaPhysicsInput=null;
   window.qaStability=()=>({car:{...car},applied:qaPhysicsInput,enabled:prefs.stabilityAssist,
     stored:JSON.parse(window.localStorage.getItem('north-drive.preferences.v1')||'{}').stabilityAssist,
     status:document.getElementById('drive').dataset.stabilityAssist,clock:document.getElementById('world-time').textContent});
   `;
   return request.respond({status:200,contentType:'text/javascript',body:s+extra});
 }catch(e){errors.push(String(e));return request.abort();}
});
try{
 await p.goto(url,{waitUntil:'domcontentloaded'});await el('#start');
 const build=await p.$eval('[data-build-version]',e=>e.textContent);
 if(process.env.QA_VERSION)assert.equal(build,process.env.QA_VERSION);
 await config('menu');assert.equal(await p.$eval('#setting-stability-assist',e=>e.checked),true);await close('menu');
 await p.select('#season-select',mobile?'summer-rain':'summer');await tap('#start');await state('driving');
 if(mobile)await touch('touchStart',[await position('throttle',1)]);else await p.keyboard.down('w');
 await wait(()=>window.qaStability().car.speed>=18&&window.qaStability().applied?.stabilityAssist===true);
 if(mobile)await touch('touchEnd');else await p.keyboard.up('w');
 await pause();const original=await snap();assert.equal(original.status,'true');
 await config('pause');await tap('#setting-stability-assist');const switched=await snap();
 assert.equal(switched.enabled,false);assert.equal(switched.stored,false);assert.equal(switched.status,'false');
 assert.deepEqual(switched.car,original.car);assert.equal(switched.clock,original.clock);await shot('disabled-in-pause');
 await close('paused');assert.deepEqual((await snap()).car,original.car);
 await resume();
 if(mobile)await touch('touchStart',await Promise.all([position('throttle',1),position('right',2),position('handbrake',3)]));
 else{await p.keyboard.down('w');await p.keyboard.down('d');await p.keyboard.down('Space');}
 await wait(()=>{const a=window.qaStability().applied;return a?.stabilityAssist===false&&a.steer===1&&a.handbrake&&a.throttle===1;});
 const t0=(await snap()).car.time;await gameTime(t0+.26);
 const sliding=await snap();assert.ok(sliding.car.slip>.02&&sliding.car.steer>.75);
 if(mobile){
   await touch('touchEnd');await touch('touchStart',await Promise.all([position('throttle',1),position('left',2)]));
 }else{await p.keyboard.up('Space');await p.keyboard.up('d');await p.keyboard.down('a');}
 await wait(()=>{const a=window.qaStability().applied;return a?.stabilityAssist===false&&a.steer===-1&&!a.handbrake;});
 const t1=(await snap()).car.time;await gameTime(t1+.34);
 const corrected=await snap();assert.ok(corrected.car.steer<-.75&&corrected.car.distance>original.car.distance+2);
 if(mobile)await touch('touchEnd');else{await p.keyboard.up('a');await p.keyboard.up('w');}
 if(mobile){const seen=await p.evaluate(()=>window.qaTrusted);for(const label of ['right','left','handbrake','throttle','stability'])assert.ok(seen.includes(label),JSON.stringify(seen));}
 await pause();await p.reload({waitUntil:'domcontentloaded'});await el('#start');
 await config('menu');assert.equal(await p.$eval('#setting-stability-assist',e=>e.checked),false);
 assert.equal((await snap()).enabled,false);await tap('#settings-reset');
 assert.equal(await p.$eval('#setting-stability-assist',e=>e.checked),true);
 assert.equal((await snap()).stored,true);await close('menu');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({mode,build,route:mobile?'summer-rain':'summer',from:original.car.speed,
   frozen:[original.car.distance,original.car.time,original.car.gear,original.clock],peakExample:sliding.car.slip,
   steeringAfterCounter:corrected.car.steer,applied:corrected.applied,retainedAfterReload:true,restoredDefault:true,errors}));
}catch(e){
 console.error('stage debug',await p.evaluate(()=>({state:document.getElementById('drive')?.dataset.state,
   route:document.getElementById('season-select')?.value,hud:document.getElementById('speed')?.textContent,
   car:window.qaStability?.(),active:[...document.querySelectorAll('.pedal.active')].map(e=>e.dataset.input)})).catch(String),errors);
 throw e;
}finally{await b.close();}
