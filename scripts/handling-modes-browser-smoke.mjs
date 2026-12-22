// Dev-server only: real browser keyboard/touch controls, with a read-only
// witness of the actual stepCar inputs and intentional-entry weight.
// QA_DEPS=/path/to/qa-tools QA_SCREENSHOTS=/tmp/modes node scripts/handling-modes-browser-smoke.mjs http://127.0.0.1:5173/ desktop
// 'touch' runs the wet road with simultaneous steering, gas and handbrake.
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
const p=await b.newPage(),errors=[];p.setDefaultTimeout(95000);p.on('pageerror',e=>errors.push(e.message));
const client=await p.createCDPSession();
await p.setViewport({width:mobile?740:960,height:mobile?390:530,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
const el=id=>p.waitForSelector(id,{visible:true}),tap=async s=>{const e=await el(s);return mobile?e.tap():e.click();};
const wait=(f,...args)=>p.waitForFunction(f,{timeout:95000,polling:150},...args);
const state=async s=>{await wait(v=>document.querySelector('#drive').dataset.state===v,s);if(process.env.QA_TRACE==='1')console.error('state',s);};
const snap=()=>p.evaluate(()=>window.qaHandling());
const config=async(context)=>{await tap('#'+context+'-settings');await state('settings');await tap('#tab-controls');};
const close=async(s)=>{await tap('#settings-close');await state(s);};
const pause=async()=>{await tap('#pause');await state('paused');};
const resume=async()=>{await tap('#resume');await state('driving');};
const touch=(type,touchPoints=[])=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
const position=async(input,id)=>({...await(await el('[data-input="'+input+'"]')).clickablePoint(),id});
const gameTime=t=>wait(time=>window.qaHandling().car.time>=time,t);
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
 const path=new URL(request.url()).pathname;
 if(!['/src/main.js','/src/physics.js'].includes(path))return request.continue();
 try{
   const r=await fetch(request.url()),original=await r.text();
   let source=original;
   if(path==='/src/main.js'){
     source=source.replace('stepCar(car,a,STEP,routeRoad(car.s));','qaHandlingInput={...a};stepCar(car,a,STEP,routeRoad(car.s));');
     source+=`
     let qaHandlingInput=null;
     window.qaHandling=()=>({car:{...car},applied:qaHandlingInput,effects:window.qaModeEffect,
       mode:prefs.handlingMode,assist:prefs.stabilityAssist,state,stored:JSON.parse(window.localStorage.getItem('north-drive.preferences.v1')||'{}'),
       note:document.getElementById('setting-handling-note').textContent});
     `;
   }else{
     source=source.replace(' let driftRange=', ' window.qaModeEffect={driftEntry,turn:handling.turn,centre:handling.centre,yaw:handling.yaw};\n let driftRange=');
     source=source.replace('   if(handling.yaw!==1)correction*=handling.yaw;', '   if(handling.yaw!==1)correction*=handling.yaw;window.qaModeEffect.correction=correction;');
   }
   assert.notEqual(source,original);
   return request.respond({status:200,contentType:'text/javascript',body:source});
 }catch(e){errors.push(String(e));return request.abort();}
});
try{
 await p.goto(url,{waitUntil:'domcontentloaded'});await el('#start');
 const build=await p.$eval('[data-build-version]',e=>e.textContent);
 if(process.env.QA_VERSION)assert.equal(build,process.env.QA_VERSION);
 await config('menu');
 assert.equal(await p.$eval('#setting-handling-mode',e=>e.value),'comfort');
 assert.equal(await p.$eval('#setting-stability-assist',e=>e.checked),true);await close('menu');
 await p.select('#season-select',mobile?'summer-rain':'summer');await tap('#start');await state('driving');
 if(mobile)await touch('touchStart',[await position('throttle',1)]);else await p.keyboard.down('w');
 await wait(()=>window.qaHandling().car.speed>=21&&window.qaHandling().applied?.handlingMode==='comfort');
 if(mobile)await touch('touchEnd');else await p.keyboard.up('w');
 await pause();const original=await snap();
 await config('pause');await p.select('#setting-handling-mode','realism');await tap('#setting-stability-assist');
 const switched=await snap();assert.equal(switched.mode,'realism');assert.equal(switched.assist,false);assert.equal(switched.stored.handlingMode,'realism');
 assert.match(switched.note,/Руль откликается быстрее/);assert.deepEqual(switched.car,original.car);await shot('realism');
 await close('paused');await resume();
 if(mobile)await touch('touchStart',await Promise.all([position('throttle',1),position('right',2)]));
 else{await p.keyboard.down('w');await p.keyboard.down('d');}
 await wait(()=>{const s=window.qaHandling();return s.applied?.handlingMode==='realism'&&!s.applied.stabilityAssist&&
   s.applied.steer===1&&s.effects?.correction===0&&s.car.steer>.60;});
 const realism=(await snap()).effects;assert.equal(realism.turn,9);assert.equal(realism.centre,8);assert.equal(realism.yaw,.55);
 if(mobile)await touch('touchEnd');else{await p.keyboard.up('d');await p.keyboard.up('w');}
 await pause();const between=await snap();
 await config('pause');await p.select('#setting-handling-mode','drift');const armed=await snap();
 assert.equal(armed.mode,'drift');assert.equal(armed.assist,false);assert.match(armed.note,/ручником и газом/);
 assert.deepEqual(armed.car,between.car);await shot('drift');await close('paused');await resume();
 if(mobile)await touch('touchStart',[await position('throttle',1)]);else await p.keyboard.down('w');
 await wait(()=>{const s=window.qaHandling();return s.car.v>6.05&&s.applied?.handlingMode==='drift'&&s.effects?.driftEntry===0;});
 if(mobile)await touch('touchStart',await Promise.all([position('throttle',1),position('right',2),position('handbrake',3)]));
 else{await p.keyboard.down('d');await p.keyboard.down('Space');}
 await wait(()=>{const s=window.qaHandling(),a=s.applied;return a?.handlingMode==='drift'&&!a.stabilityAssist&&a.steer===1&&a.handbrake&&a.throttle===1&&s.effects.driftEntry>.06;});
 const peak=await snap();assert.equal(peak.effects.correction,0);
 if(mobile){await touch('touchEnd');await touch('touchStart',[await position('left',2)]);}
 else{await p.keyboard.up('Space');await p.keyboard.up('d');await p.keyboard.up('w');await p.keyboard.down('a');}
 await wait(()=>{const s=window.qaHandling();return s.effects?.driftEntry===0&&s.applied?.steer===-1&&!s.applied.handbrake;});
 const t=(await snap()).car.time;await gameTime(t+.29);
 const caught=await snap();assert.ok(caught.car.steer<-.62&&caught.car.distance>original.car.distance+2);
 if(mobile)await touch('touchEnd');else await p.keyboard.up('a');
 if(mobile){const seen=await p.evaluate(()=>window.qaTrusted);for(const label of ['right','left','handbrake','throttle','stability'])assert.ok(seen.includes(label),JSON.stringify(seen));}
 await pause();await p.reload({waitUntil:'domcontentloaded'});await el('#start');
 await config('menu');assert.equal(await p.$eval('#setting-handling-mode',e=>e.value),'drift');
 assert.equal(await p.$eval('#setting-stability-assist',e=>e.checked),false);
 assert.equal((await snap()).mode,'drift');await tap('#settings-reset');
 assert.equal(await p.$eval('#setting-handling-mode',e=>e.value),'comfort');
 assert.equal(await p.$eval('#setting-stability-assist',e=>e.checked),true);
 assert.equal((await snap()).stored.handlingMode,'comfort');await close('menu');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({mode,build,route:mobile?'summer-rain':'summer',from:original.car.speed,realism,
   draft:{input:peak.applied,effect:peak.effects,steeringAfterCounter:caught.car.steer},
   retainedAfterReload:true,restoredDefaults:true,statePreservedInPause:true,errors}));
}catch(e){
 console.error('stage debug',await p.evaluate(()=>({state:document.getElementById('drive')?.dataset.state,
   route:document.getElementById('season-select')?.value,hud:document.getElementById('speed')?.textContent,
   car:window.qaHandling?.(),active:[...document.querySelectorAll('.pedal.active')].map(e=>e.dataset.input)})).catch(String),errors);
 throw e;
}finally{await b.close();}
