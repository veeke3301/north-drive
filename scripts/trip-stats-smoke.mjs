// Run against a local preview using Puppeteer and Chromium in QA_DEPS:
// QA_DEPS=/path/to/qa-tools QA_SCREENSHOTS=/tmp/stats node scripts/trip-stats-smoke.mjs http://127.0.0.1:4173/ portrait
// Profiles: desktop, portrait (320x568), short (568x260). Set QA_VERSION / QA_ASSET to pin the build.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const [url,mode='desktop']=process.argv.slice(2),mobile=mode!=='desktop';
assert.ok(['desktop','portrait','short'].includes(mode));
const req=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(req.resolve(n)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const out=process.env.QA_SCREENSHOTS;
if(out)await mkdir(out,{recursive:true});
const b=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const p=await b.newPage(),errors=[];p.setDefaultTimeout(75000);p.on('pageerror',e=>errors.push(e.message));
const client=await p.createCDPSession();const [width,height]=mode==='desktop'?[900,540]:mode==='portrait'?[320,568]:[568,260];
await p.setViewport({width,height,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:width>height});
if(mobile)await client.send('Emulation.setSafeAreaInsetsOverride',
 {insets:mode==='portrait'?{top:26,bottom:22,left:5,right:7}:{top:0,bottom:14,left:24,right:31}});
await p.evaluateOnNewDocument(()=>{
 if(localStorage.getItem('north-drive.preferences.v1')===null)
   localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',reducedMotion:true}));
});
const el=id=>p.waitForSelector(id,{visible:true}),tap=async s=>{const e=await el(s);return mobile?e.tap():e.click();};
const wait=(f,...args)=>p.waitForFunction(f,{timeout:75000,polling:150},...args);
const state=s=>wait(v=>document.querySelector('#drive').dataset.state===v,s);
const hit=s=>p.$eval(s,e=>{
 const r=e.getBoundingClientRect(),at=(x,y)=>{const a=document.elementFromPoint(x,y);return e===a||e.contains(a);};
 return {center:at((r.left+r.right)/2,(r.top+r.bottom)/2),onscreen:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight};
});
const stats=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('north-drive.trip-stats.v1')||'{}').vehicles??{});
const dialog=async()=>{await tap('#menu-stats');await el('#stats-close');assert.equal(await p.$eval('#stats-dialog',e=>e.open),true);};
const close=async()=>{if(mobile)await tap('#stats-close');else await p.keyboard.press('Escape');
 await wait(()=>!document.getElementById('stats-dialog').open);
 assert.equal(await p.evaluate(()=>document.activeElement?.id),'menu-stats');
};
const ids=['e34','priora','f90','jzx100','w212'];
const displayed=()=>p.$$eval('#vehicle-stats tr',rows=>Object.fromEntries(rows.map(r=>[r.dataset.vehicle,
 [...r.querySelectorAll('td')].map(e=>Number(e.textContent.replace(/\s/g,'').replace(',','.')))])));
const round=(v,power)=>Math.round(v*power)/power;
async function drive(){
 await state('driving');
 if(mobile){
   const point=await(await el('[data-input="throttle"]')).clickablePoint();
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
 }else await p.keyboard.down('w');
 await wait(()=>document.querySelector('#distance').textContent!=='0,00'&&+document.querySelector('#speed').textContent>=15);
 if(mobile)await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await p.keyboard.up('w');
}
const take=async label=>{if(out)await p.screenshot({path:resolve(out,mode+'-'+label+'.png')});};
try{
 await p.goto(url,{waitUntil:'domcontentloaded'});await el('#start');
 const build=await p.$eval('[data-build-version]',e=>e.textContent),asset=await p.$eval('script[type="module"][src]',e=>new URL(e.src).pathname.split('/').at(-1));
 if(process.env.QA_VERSION)assert.equal(build,process.env.QA_VERSION);
 if(process.env.QA_ASSET)assert.equal(asset,process.env.QA_ASSET);
 const hits={};
 for(const s of ['#start','#menu-settings','#menu-garage','#menu-stats','.home-actions [data-fullscreen-toggle]']){
   hits[s]=await hit(s);assert.deepEqual(hits[s],{center:true,onscreen:true},s+' '+JSON.stringify(hits[s]));
 }
 await dialog();assert.deepEqual(await displayed(),Object.fromEntries(ids.map(id=>[id,[0,0]])));
 assert.deepEqual(await hit('#stats-close'),{center:true,onscreen:true});
 assert.equal(await p.$eval('#stats-note',e=>e.textContent.includes('только в этом браузере')),true);
 await close();
 await p.select('#season-select','summer');await tap('#start');await state('driving');await drive();
 await tap('#pause');await state('paused');const saved=await stats();
 const frozen=await p.$eval('#distance',e=>Number(e.textContent.replace(',','.'))*1000);
 assert.ok(saved.e34.meters>0&&saved.e34.topKph>=15);
 assert.ok(Math.abs(saved.e34.meters-frozen)<7,JSON.stringify({stored:saved.e34,frozen}));
 await tap('#pause-settings');await state('settings');await tap('#settings-close');await state('paused');
 assert.deepEqual(await stats(),saved,'opening and closing pause settings cannot count a trip twice');
 await tap('#exit');await state('menu');await dialog();
 const first=await displayed();assert.deepEqual(first.e34,[round(saved.e34.meters/1000,100),round(saved.e34.topKph,1)]);
 for(const id of ids.slice(1))assert.deepEqual(first[id],[0,0]);await take('first-trip');await close();
 await tap('#menu-garage');await state('garage');await tap('[data-vehicle="priora"]');await tap('#garage-start');await drive();
 // Reload a moving car without first pausing: pagehide must commit the last
 // partial trip once and must never add the already-saved BMW trip again.
 await p.reload({waitUntil:'domcontentloaded'});await el('#start');await state('menu');
 const second=await stats();assert.deepEqual(second.e34,saved.e34);assert.ok(second.priora.meters>0&&second.priora.topKph>=15);
 await dialog();const final=await displayed();
 assert.deepEqual(final.priora,[round(second.priora.meters/1000,100),round(second.priora.topKph,1)]);
 assert.deepEqual(final.e34,first.e34);assert.deepEqual(Object.keys(final),ids);
 const layout=await p.$eval('.stats-card .settings-scroll',e=>({
   width:e.clientWidth,scrollWidth:e.scrollWidth,height:e.clientHeight,scrollHeight:e.scrollHeight,
   dialogTop:e.closest('dialog').getBoundingClientRect().top,dialogBottom:e.closest('dialog').getBoundingClientRect().bottom
 }));
 assert.ok(layout.scrollWidth<=layout.width&&layout.dialogTop>=0&&layout.dialogBottom<=height,JSON.stringify(layout));
 await take('stats-two-cars');await close();
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({mode,build,asset,saved,second,final,hits,layout,errors}));
}finally{await b.close();}
