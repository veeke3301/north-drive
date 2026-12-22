// Dev-server only: real button/key controls and actual night-rendered road pixels.
// QA_DEPS=/path/to/qa-tools QA_SCREENSHOTS=/tmp/high-beam node scripts/high-beam-browser-smoke.mjs http://127.0.0.1:5173/ desktop
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const [url,mode='desktop']=process.argv.slice(2),mobile=mode==='touch';
assert.ok(['desktop','touch'].includes(mode));assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname));
const rq=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(rq.resolve(n)).href)).default;
const [p,c,{PNG}]=await Promise.all(['puppeteer-core','@sparticuz/chromium','pngjs'].map(use));
const out=process.env.QA_SCREENSHOTS;if(out)await mkdir(out,{recursive:true});
const b=await p.launch({executablePath:await c.executablePath(),args:[...c.args,'--enable-unsafe-swiftshader']});
const page=await b.newPage(),errors=[];page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
const width=mobile?740:960,height=mobile?390:530;
await page.setViewport({width,height,hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1});
const el=s=>page.waitForSelector(s,{visible:true}),tap=async s=>{const e=await el(s);return mobile?e.tap():e.click();};
const wait=(f,...args)=>page.waitForFunction(f,{timeout:90000,polling:150},...args);
const state=async s=>{await wait(v=>document.querySelector('#drive').dataset.state===v,s);if(process.env.QA_TRACE==='1')console.error('state',s);};
const snap=()=>page.evaluate(()=>window.qaHighBeam());
const step=async(expected)=>{
 if(mobile)await tap('#headlights');else await page.keyboard.press('l');
 await wait(v=>document.getElementById('headlights').dataset.mode===v,expected);
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const a=await snap();assert.equal(a.mode,expected);return a;
};
const shot=async label=>{
 // Compare the same physical road and camera without HTML elements in the samples.
 await page.evaluate(()=>{
   const mask=document.createElement('style');mask.id='qa-headlight-mask';
   mask.textContent='#hud,#touch-controls,#instruments,#hints{visibility:hidden!important}';document.head.append(mask);
 });
 try{
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const img=Buffer.from(await page.screenshot());
   if(out)await writeFile(resolve(out,mode+'-'+label+'.png'),img);
   return PNG.sync.read(img);
 }finally{await page.evaluate(()=>document.getElementById('qa-headlight-mask')?.remove());}
};
const mean=(img,coords)=>{
 let sum=0,count=0;
 for(const [x,y] of coords){
   const col=Math.round((x+1)*img.width*.5),row=Math.round((1-y)*img.height*.5);
   if(col<2||row<2||col>=img.width-2||row>=img.height-2)continue;
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
     const n=((row+j)*img.width+col+i)*4;
     sum+=.2126*img.data[n]+.7152*img.data[n+1]+.0722*img.data[n+2];count++;
   }
 }
 assert.ok(count>=18,JSON.stringify(coords));return sum/count;
};
const grid=(distances,offsets)=>distances.flatMap(s=>offsets.map(o=>[s,o]));
await page.evaluateOnNewDocument(()=>{
 if(localStorage.getItem('north-drive.preferences.v1')===null)
   localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',reducedMotion:true}));
 localStorage.setItem('north-drive.camera','chase');window.qaHeadlightFreeze=true;
});
await page.setRequestInterception(true);
page.on('request',async request=>{
 const path=new URL(request.url()).pathname;if(!['/src/main.js','/src/render.js'].includes(path))return request.continue();
 try{
   let s=await(await fetch(request.url())).text(),original=s;
   if(path==='/src/main.js'){
     s=s.replace('stepCar(car,a,STEP,routeRoad(car.s));','if(!window.qaHeadlightFreeze)stepCar(car,a,STEP,routeRoad(car.s));');
     s+='\nwindow.qaHighBeam=()=>({mode:ui.headlights.dataset.mode,state,car:{...car},...view.getDiagnostics()});window.qaRoadPoints=pts=>view.qaRoadPoints(pts);';
   }else{
     s=s.replace('return {season,mirror:','return {season,qaHead:rig.lamps.map(m=>m.emissiveIntensity),qaTail:rig.tail.emissiveIntensity,mirror:');
     s=s.replace(' return {frame,redrawLastRoadFrame',`
      function qaRoadPoints(pts){
        const roadMeshes=[...chunks.values()].map(({group})=>group.getObjectByName(SUMMER_PAVEMENT)).filter(Boolean);
        const ray=new T.Raycaster();
        return pts.map(([s,o])=>{
          const [x,y,z]=worldPoint(s,o,0,activeRoad(s));
          const p=new T.Vector3(x-originX,y,z-originZ).project(cam);
          ray.setFromCamera(new T.Vector2(p.x,p.y),cam);
          const hit=ray.intersectObjects(roadMeshes,false)[0];
          return [p.x,p.y,hit?-hit.point.z-originZ:null,s];
        });
      }
      return {frame,qaRoadPoints,redrawLastRoadFrame`);
   }
   assert.notEqual(s,original);
   return request.respond({status:200,contentType:'text/javascript',body:s});
 }catch(e){errors.push(String(e));return request.abort();}
});
try{
 await page.goto(url,{waitUntil:'domcontentloaded'});await el('#start');
 const build=await page.$eval('[data-build-version]',e=>e.textContent);
 if(process.env.QA_VERSION)assert.equal(build,process.env.QA_VERSION);
 assert.equal(await page.$eval('#headlights',e=>e.disabled),true);
 await page.select('#season-select','summer');await tap('#menu-settings');await state('settings');await tap('#tab-graphics');
 await tap('#setting-custom-time');await page.$eval('#setting-time-of-day',e=>{
   e.value='50';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
 });
 await tap('#settings-close');await state('menu');await tap('#start');await state('driving');
 await wait(()=>window.qaHighBeam().clock.headlights>.95);const auto=await snap();assert.equal(auto.mode,'auto');
 const off=await step('off');assert.equal(off.dusk.projectors,0);const offShot=await shot('night-off');
 const low=await step('low');assert.equal(low.dusk.projectors,mobile?1:2);const lowShot=await shot('night-low');
 const high=await step('high');assert.equal(high.dusk.mode,'high');assert.equal(high.dusk.projectors,low.dusk.projectors);
 assert.ok(high.dusk.angle<low.dusk.angle&&high.dusk.range>low.dusk.range);assert.equal(high.dusk.shadowMaps,0);
 assert.deepEqual(high.qaHead,low.qaHead);assert.equal(high.qaTail,low.qaTail);
 assert.deepEqual(high.car,low.car);const highShot=await shot('night-high');
 const offsets=[-.8,-.4,0,.3,.75,1.3,1.8,2.4],stations=Array.from({length:31},(_,i)=>10+i*2);
 const road=await page.evaluate(pts=>window.qaRoadPoints(pts),grid(stations,offsets)),
   sky=grid([-.76,-.55,-.37,.21],[.69,.75,.81]);
 // Compute effective reach from the same five-unit RGB luminance gain in
 // both beams, along a real visible strip of road at two-metre intervals.
 const levels=[];
 for(const dist of stations){
   const region=road.filter(([, ,hit,s])=>s===dist&&hit!==null&&Math.abs(hit-s)<2.2);
   if(region.length<5)continue;
   const [offLux,lowLux,highLux]=[offShot,lowShot,highShot].map(v=>mean(v,region));
   levels.push({dist,low:lowLux-offLux,high:highLux-offLux});
 }
 assert.ok(levels.length>=20,JSON.stringify(levels));
 const reach=label=>levels.reduce((last,row,i)=>i>0&&row.dist-levels[i-1].dist===2&&
   row[label]>=5&&levels[i-1][label]>=5?row.dist:last,0);
 const lowReach=reach('low'),highReach=reach('high');
 const beams={lowReach,highReach,extraReach:highReach-lowReach,
   near:levels.filter(v=>v.dist<=16).map(v=>[v.dist,+v.low.toFixed(2),+v.high.toFixed(2)]),
   far:levels.filter(v=>v.dist>=38&&v.dist<=48).map(v=>[v.dist,+v.low.toFixed(2),+v.high.toFixed(2)]),
   sky:[offShot,lowShot,highShot].map(v=>mean(v,sky))};
 if(process.env.QA_TRACE==='1')console.error('beam measurements',JSON.stringify(beams));
 assert.ok(lowReach>=16&&highReach-lowReach>=20,JSON.stringify(beams));
 assert.ok(beams.far.some(([,l,h])=>h-l>5&&l<2),JSON.stringify(beams));
 assert.ok(Math.max(...beams.sky)-Math.min(...beams.sky)<1,JSON.stringify(beams));
 if(out)await page.screenshot({path:resolve(out,mode+'-high-hud.png')});
 await tap('#pause');await state('paused');assert.equal(await page.$eval('#headlights',e=>e.disabled),true);
 await page.keyboard.press('l');assert.equal((await snap()).mode,'high');assert.equal((await snap()).dusk.mode,'high');
 await tap('#resume');await state('driving');assert.equal((await snap()).mode,'high');
 await step('auto');await step('off');await step('low');await step('high');await tap('#pause');await state('paused');
 await tap('#restart');await state('driving');await wait(()=>window.qaHighBeam().dusk.mode==='low');
 assert.equal((await snap()).mode,'auto');await step('off');await step('low');await step('high');await tap('#pause');
 await state('paused');await tap('#exit');await state('menu');await wait(()=>window.qaHighBeam().dusk.mode==='low');
 assert.equal(await page.$eval('#headlights',e=>e.disabled),true);await tap('#start');await state('driving');
 assert.equal((await snap()).mode,'auto');assert.deepEqual(errors,[]);
 console.log(JSON.stringify({mode,build,beams,high:{angle:high.dusk.angle,reach:high.dusk.range},low:{angle:low.dusk.angle,reach:low.dusk.range},projectors:high.dusk.projectors,
   modelsUnchanged:true,pausePreserves:true,menuRestoresAutoOptics:true,newTripAuto:true,errors}));
}finally{await b.close();}
