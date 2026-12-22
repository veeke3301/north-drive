// Serve dist/ via HTTP, then use an existing Puppeteer + Chromium tool directory:
// QA_DEPS=/path/to/qa-tools QA_SCREENSHOTS=/tmp/snow node scripts/live-winter-snow-smoke.mjs http://127.0.0.1:4173/ desktop
// 'touch' runs manual world time on an emulated phone; desktop checks the automatic clock.
// QA_SOURCE=1 adds exact live car, weather and wiper sound probes to a local Vite dev page only.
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
const b=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const p=await b.newPage(),errors=[];p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));
const client=await p.createCDPSession();
await p.setViewport({width:mobile?740:960,height:mobile?390:530,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
const el=id=>p.waitForSelector(id,{visible:true}),tap=async s=>{const e=await el(s);return mobile?e.tap():e.click();};
const wait=(f,...args)=>p.waitForFunction(f,{timeout:90000,polling:150},...args);
const state=s=>wait(v=>document.querySelector('#drive').dataset.state===v,s);
const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const snap=()=>p.evaluate(()=>{
 const q=id=>document.getElementById(id),d=q('drive').dataset,stored=k=>localStorage.getItem('north-drive.'+k);
 return {trip:['distance','speed','gear','trip-time','world-time'].map(k=>q(k).textContent),
   season:d.season,rain:d.summerRain==='true',snow:d.winterSnow==='true',dusk:d.winterDusk==='true',fog:d.dryFog==='true',
   storedFog:JSON.parse(stored('preferences.v1')).dryFog,storedDusk:stored('winter-light.v1'),
   storedSnow:stored('map.winter-snow'),storedRain:stored('map.summer-rain'),storedTime:stored('time-of-day.v1'),storedAuto:stored('time-cycle.v1'),
   wipers:!q('wipers').hidden,mode:q('wipers').dataset.mode,route:q('season-select').value,
   snowEnabled:!q('setting-winter-snow').disabled,rainEnabled:!q('setting-summer-rain').disabled,
   fogEnabled:!q('setting-dry-fog').disabled,diagnostic:window.qaLiveSnow?.()};
});
const phase=async(active,before,dusk)=>{
 await wait(v=>document.querySelector('#drive').dataset.winterSnow===String(v),active);await frame();
 const a=await snap(),restoreDusk=!active&&dusk;
 assert.deepEqual(a.trip,before.trip);assert.equal(a.snow,active);assert.equal(a.dusk,restoreDusk);assert.equal(a.rain,false);
 assert.equal(a.fog,!active&&!dusk);assert.equal(a.storedFog,true);assert.equal(a.storedTime,before.storedTime);assert.equal(a.storedAuto,before.storedAuto);
 assert.equal(a.fogEnabled,!active&&!dusk);assert.equal(a.wipers,active);
 assert.equal(a.route,active?'winter-snow':restoreDusk?'winter-dusk':'winter');
 assert.equal(a.storedSnow,active?'1':'0');assert.equal(a.storedRain,'1');assert.equal(a.storedDusk,before.storedDusk);
 if(probe){
   assert.deepEqual(a.diagnostic.car,before.diagnostic.car);assert.equal(a.diagnostic.fog,!active&&!dusk);
   assert.equal(a.diagnostic.snow.selected,active);assert.equal(a.diagnostic.dusk,restoreDusk);assert.equal(a.diagnostic.rain,false);
   assert.equal(a.diagnostic.clock,before.diagnostic.clock);assert.equal(!!a.diagnostic.snow.glass,active);
   if(active)assert.ok(a.diagnostic.snow.points>before.diagnostic.snow.points);
 }return a;
};
const pause=async()=>{await tap('#pause');await state('paused');};
const settings=async(context)=>{await tap('#'+context+'-settings');await state('settings');await tap('#tab-graphics');};
const close=async(s)=>{await tap('#settings-close');await state(s);};
const resume=async()=>{await tap('#resume');await state('driving');};
const take=async(name)=>{if(dest)await p.screenshot({path:resolve(dest,mode+'-'+name+'.png')});};
await p.evaluateOnNewDocument(mobile=>{
 if(sessionStorage.snowInit)return;sessionStorage.snowInit='1';
 localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',transmission:'manual',dryFog:true}));
 localStorage.setItem('north-drive.time-of-day.v1','1035');if(!mobile)localStorage.setItem('north-drive.time-cycle.v1','1');
 localStorage.setItem('north-drive.camera','cockpit');
 // Simulate saved weather from a previous summer trip. It must not leak into winter.
 localStorage.setItem('north-drive.map.summer-rain','1');
},mobile);
if(probe){
 await p.setRequestInterception(true);
 p.on('request',async r=>{
   if(new URL(r.url()).pathname!=='/src/main.js')return r.continue();
   const script=await(await fetch(r.url())).text();
   const extra=`
   const qaEdges=[],realWiper=audio.wiperStroke.bind(audio);
   audio.wiperStroke=(edge,cockpit,weather)=>{if(cockpit)qaEdges.push(weather);return realWiper(edge,cockpit,weather);};
   window.qaLiveSnow=()=>{const d=view.getDiagnostics();return {car:{...car},clock:d.clock.minutes,fog:d.fog.selected,
     snow:d.snowfall,rain:d.rain.selected,dusk:d.dusk.selected,edges:qaEdges.slice()};};
   `;
   return r.respond({status:200,contentType:'text/javascript',body:script+extra});
 });
}
try{
 await p.goto(url,{waitUntil:'domcontentloaded'});await el('#start');
 const build=await p.$eval('[data-build-version]',e=>e.textContent),asset=await p.$eval('script[type="module"][src]',e=>new URL(e.src).pathname.split('/').at(-1));
 if(process.env.QA_VERSION)assert.equal(build,process.env.QA_VERSION);
 if(process.env.QA_ASSET)assert.equal(asset,process.env.QA_ASSET);
 const dusk=mobile;await p.select('#season-select',dusk?'winter-dusk':'winter');
 const day=await snap();assert.equal(day.rain,false);assert.equal(day.dusk,dusk);assert.equal(day.fog,!dusk);assert.equal(day.wipers,false);
 await tap('#start');await state('driving');
 if(mobile){await tap('[data-input="shift-up"]');const point=await(await el('[data-input="throttle"]')).clickablePoint();
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
 }else{await p.keyboard.press('Shift');await p.keyboard.down('w');}
 await wait(()=>document.querySelector('#distance').textContent!=='0,00'&&document.querySelector('#gear').textContent==='2'&&+document.querySelector('#speed').textContent>=10);
 if(mobile)await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await p.keyboard.up('w');
 await pause();const dry=await snap();assert.equal(dry.trip[2],'2');
 await settings('pause');await tap('#setting-winter-snow');const snowy=await phase(true,dry,dusk);
 await close('paused');await resume();
 if(probe)await wait(()=>window.qaLiveSnow().snow.glass?.drops>0);
 await tap('#wipers');await tap('#wipers');assert.equal((await snap()).mode,'slow');
 if(probe)await wait(()=>window.qaLiveSnow().edges.includes('snow')&&window.qaLiveSnow().snow.glass?.cleared>0);
 if(!mobile)await wait(clock=>document.querySelector('#world-time').textContent!==clock,dry.trip[4]);
 else assert.equal((await snap()).trip[4],dry.trip[4]);
 await take('snow-cockpit');
 await pause();const snowTrip=await snap();await settings('pause');await tap('#setting-winter-snow');const restored=await phase(false,snowTrip,dusk);
 await close('paused');await resume();await take(dusk?'restored-dusk':'restored-fog');
 await pause();const resumed=await snap();await settings('pause');await tap('#setting-winter-snow');
 const again=await phase(true,resumed,dusk);assert.equal(again.mode,'slow');await close('paused');await resume();
 await p.reload({waitUntil:'domcontentloaded'});await el('#start');const reloaded=await snap();
 assert.equal(reloaded.route,'winter-snow');assert.equal(reloaded.dusk,false);assert.equal(reloaded.mode,'slow');assert.equal(reloaded.storedFog,true);
 await settings('menu');await tap('#setting-winter-snow');const fallback=await snap();
 assert.equal(fallback.route,dusk?'winter-dusk':'winter');assert.equal(fallback.fog,!dusk);assert.equal(fallback.storedDusk,dusk?'dusk':'day');await close('menu');
 // The dedicated snow entry stays selectable; the latest compatible winter base remains remembered.
 await p.select('#season-select','winter-snow');assert.equal((await snap()).snow,true);
 await p.select('#season-select','summer-rain');await settings('menu');const rain=await snap();
 assert.equal(rain.snowEnabled,false);assert.equal(rain.rainEnabled,true);assert.equal(rain.snow,false);assert.equal(rain.rain,true);assert.equal(rain.storedSnow,'1');
 assert.deepEqual(errors,[]);console.log(JSON.stringify({mode,build,asset,probe,initial:dry.trip,snow:snowy.trip,
   restored:restored.route,defaultFogRestored:restored.fog,points:probe?[dry.diagnostic.snow.points,snowy.diagnostic.snow.points]:null,
   snowWiper:probe?snowTrip.diagnostic.edges.includes('snow'):null,storedAfterReload:reloaded.route,errors}));
}finally{await b.close();}
