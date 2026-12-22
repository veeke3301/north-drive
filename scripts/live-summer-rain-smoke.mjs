// Start a local production preview, then:
// QA_DEPS=/path/to/qa-tools QA_SCREENSHOTS=/tmp/rain node scripts/live-summer-rain-smoke.mjs http://127.0.0.1:4173/ desktop
// 'touch' runs with an emulated phone. QA_SOURCE=1 also probes the local Vite
// dev build's real car, road sampler, audio input and renderer, without shipping a debug global.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
const [url,mode='desktop']=process.argv.slice(2),mobile=mode==='touch',probe=process.env.QA_SOURCE==='1';
assert.ok(['desktop','touch'].includes(mode));
if(probe)assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname),'QA_SOURCE must be a local dev server');
const req=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(req.resolve(n)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const dest=process.env.QA_SCREENSHOTS;if(dest)await mkdir(dest,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const page=await browser.newPage(),errors=[];page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
const client=await page.createCDPSession();await page.setViewport({width:mobile?740:960,height:mobile?390:530,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
const el=id=>page.waitForSelector(id,{visible:true}),tap=async s=>{const e=await el(s);return mobile?e.tap():e.click();};
const wait=(f,...args)=>page.waitForFunction(f,{timeout:90000,polling:150},...args);
const state=s=>wait(v=>document.querySelector('#drive').dataset.state===v,s);
const snap=()=>page.evaluate(()=>{
 const q=id=>document.getElementById(id);
 return {trip:['distance','speed','gear','trip-time','world-time'].map(k=>q(k).textContent),
   season:q('drive').dataset.season,rain:q('drive').dataset.summerRain==='true',fog:q('drive').dataset.dryFog==='true',
   storedFog:JSON.parse(localStorage.getItem('north-drive.preferences.v1')).dryFog,storedRain:localStorage.getItem('north-drive.map.summer-rain'),
   wipers:!q('wipers').hidden,mode:q('wipers').dataset.mode,route:q('season-select').value,
   rainEnabled:!q('setting-summer-rain').disabled,fogEnabled:!q('setting-dry-fog').disabled,diagnostic:window.qaLiveRain?.()};
});
const phase=async(active,before)=>{
 await wait(v=>document.querySelector('#drive').dataset.summerRain===String(v),active);
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const a=await snap();assert.deepEqual(a.trip,before.trip);assert.equal(a.rain,active);assert.equal(a.fog,!active);assert.equal(a.storedFog,true);
 assert.equal(a.fogEnabled,!active);assert.equal(a.wipers,active);assert.equal(a.route,active?'summer-rain':'summer');assert.equal(a.storedRain,active?'1':'0');
 if(probe){
   assert.deepEqual(a.diagnostic.car,before.diagnostic.car);assert.equal(a.diagnostic.wet.selected,active);
   assert.equal(a.diagnostic.road,active ? .68 : .86);assert.equal(a.diagnostic.fog,!active);assert.equal(a.diagnostic.wet.streaks>0,active);
   assert.equal(a.diagnostic.wet.pavement==='dry',!active);assert.equal(!!a.diagnostic.wet.glass,active);
 }return a;
};
const pause=async()=>{await tap('#pause');await state('paused');};
const settings=async(context)=>{await tap('#'+context+'-settings');await state('settings');await tap('#tab-graphics');};
const close=async(s)=>{await tap('#settings-close');await state(s);};
const resume=async()=>{await tap('#resume');await state('driving');};
const take=async(name)=>{if(dest)await page.screenshot({path:resolve(dest,mode+'-'+name+'.png')});};
await page.evaluateOnNewDocument(()=>{
 if(sessionStorage.rainInit)return;sessionStorage.rainInit='1';
 localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',transmission:'manual',dryFog:true}));
 localStorage.setItem('north-drive.time-of-day.v1','810');localStorage.setItem('north-drive.time-cycle.v1','1');
 localStorage.setItem('north-drive.camera','cockpit');
});
if(probe){
 await page.setRequestInterception(true);
 page.on('request',async r=>{
   if(new URL(r.url()).pathname!=='/src/main.js')return r.continue();
   const script=await(await fetch(r.url())).text();
   const extra=`
   let qaAudioLevel=null;const realUpdate=audio.update.bind(audio);audio.update=(...args)=>{qaAudioLevel=args[3];return realUpdate(...args);};
   window.qaLiveRain=()=>({car:{...car},road:routeRoad(car.s).grip,wet:view.getDiagnostics().rain,
     fog:view.getDiagnostics().fog.selected,audioLevel:qaAudioLevel});
   `;
   return r.respond({status:200,contentType:'text/javascript',body:script+extra});
 });
}
try{
 await page.goto(url,{waitUntil:'domcontentloaded'});await el('#start');
 const build=await page.$eval('[data-build-version]',e=>e.textContent),asset=await page.$eval('script[type="module"][src]',e=>new URL(e.src).pathname.split('/').at(-1));
 if(process.env.QA_VERSION)assert.equal(build,process.env.QA_VERSION);
 if(process.env.QA_ASSET)assert.equal(asset,process.env.QA_ASSET);
 await settings('menu');assert.equal((await snap()).rainEnabled,false);await close('menu');
 await page.select('#season-select','summer');await tap('#start');await state('driving');
 if(mobile){await tap('[data-input="shift-up"]');const p=await(await el('[data-input="throttle"]')).clickablePoint();
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...p,id:1}]});
 }else{await page.keyboard.press('Shift');await page.keyboard.down('w');}
 await wait(()=>document.querySelector('#distance').textContent!=='0,00'&&document.querySelector('#gear').textContent==='2'&&+document.querySelector('#speed').textContent>=10);
 if(mobile)await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.keyboard.up('w');
 await pause();const dry=await snap();assert.equal(dry.fog,true);assert.equal(dry.wipers,false);assert.equal(dry.trip[2],'2');
 await settings('pause');await tap('#setting-summer-rain');const wet=await phase(true,dry);
 await close('paused');await resume();await wait(()=>document.querySelector('#trip-time').textContent!=='00:00');
 if(probe)await wait(()=>window.qaLiveRain().audioLevel===.53&&window.qaLiveRain().wet.glass?.drops>0);
 await tap('#wipers');await tap('#wipers');assert.equal((await snap()).mode,'slow');await take('rain-cockpit');
 await pause();const wetTrip=await snap();await settings('pause');await tap('#setting-summer-rain');await phase(false,wetTrip);
 await close('paused');await resume();if(probe)await wait(()=>window.qaLiveRain().audioLevel===0);
 await take('restored-fog');await pause();const fogTrip=await snap();await settings('pause');await tap('#setting-summer-rain');
 const restored=await phase(true,fogTrip);assert.equal(restored.mode,'slow');await close('paused');await resume();
 await page.reload({waitUntil:'domcontentloaded'});await el('#start');const reloaded=await snap();
 assert.equal(reloaded.route,'summer-rain');assert.equal(reloaded.mode,'slow');assert.equal(reloaded.storedFog,true);
 // Disabling rain must not introduce fog when the driver never requested it.
 await settings('menu');await tap('#setting-summer-rain');await tap('#setting-dry-fog');
 await tap('#setting-summer-rain');await tap('#setting-summer-rain');const clear=await snap();
 assert.equal(clear.fog,false);assert.equal(clear.storedFog,false);assert.equal(clear.fogEnabled,true);await close('menu');
 await page.select('#season-select','winter-snow');await settings('menu');const winter=await snap();assert.equal(winter.rainEnabled,false);assert.equal(winter.fogEnabled,false);assert.equal(winter.rain,false);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({mode,build,asset,probe,initial:dry.trip,wet:wet.trip,again:restored.trip,road:probe?[dry.diagnostic.road,wet.diagnostic.road]:null,streaks:wet.diagnostic?.wet.streaks,storedAfterReload:reloaded.route,errors}));
}finally{await browser.close();}
