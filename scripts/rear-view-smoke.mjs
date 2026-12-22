// Dev-server only: probes real mirror framebuffer pixels, not a production debug flag.
// QA_DEPS=/path/to/qa-tools QA_SCREENSHOTS=/tmp/mirror node scripts/rear-view-smoke.mjs http://127.0.0.1:5173/ desktop
// 'touch' selects the RHD Toyota and uses trusted mobile touch buttons.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const [url,mode='desktop']=process.argv.slice(2),mobile=mode==='touch';
assert.ok(['desktop','touch'].includes(mode));assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname));
const req=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(req.resolve(n)).href)).default;
const [puppeteer,chromium,{PNG}]=await Promise.all(['puppeteer-core','@sparticuz/chromium','pngjs'].map(use));
const out=process.env.QA_SCREENSHOTS;if(out)await mkdir(out,{recursive:true});
const b=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const p=await b.newPage(),errors=[];p.setDefaultTimeout(85000);p.on('pageerror',e=>errors.push(e.message));
const client=await p.createCDPSession();await p.setViewport({width:mobile?740:960,height:mobile?390:530,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
const el=id=>p.waitForSelector(id,{visible:true}),tap=async s=>{const e=await el(s);return mobile?e.tap():e.click();};
const wait=(f,...args)=>p.waitForFunction(f,{timeout:85000,polling:150},...args);
const state=s=>wait(v=>document.querySelector('#drive').dataset.state===v,s);
const config=async(context)=>{await tap('#'+context+'-settings');await state('settings');await tap('#tab-graphics');};
const close=async(s)=>{await tap('#settings-close');await state(s);};
const pause=async()=>{await tap('#pause');await state('paused');};
const resume=async()=>{await tap('#resume');await state('driving');};
const mirror=()=>p.evaluate(()=>window.qaMirrorStatus().mirror);
const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const rgba=async()=>p.evaluate(()=>window.qaMirrorPixels());
const measure=shot=>{
 const png=new PNG({width:shot.width,height:shot.height}),colors=new Set();
 const pixels=Buffer.from(shot.pixels);
 for(let y=0;y<shot.height;y++){
   pixels.copy(png.data,y*shot.width*4,(shot.height-1-y)*shot.width*4,(shot.height-y)*shot.width*4);
 }
 let lit=0,opaque=0,topLit=0;const topCount=shot.width*Math.floor(shot.height/4);
 for(let i=0;i<png.data.length;i+=4){
   const [r,g,b,a]=png.data.subarray(i,i+4);if(Math.max(r,g,b)>18){lit++;if(i/4<topCount)topLit++;}if(a===255)opaque++;
   colors.add([r>>3,g>>3,b>>3].join(','));
 }
 assert.ok(lit>shot.width*shot.height*.40&&colors.size>=18&&opaque>shot.width*shot.height*.99,JSON.stringify({lit,opaque,colors:colors.size}));
 assert.ok(topLit/topCount>.90,JSON.stringify({topLit,topCount,message:"the real sky must remain visible within the mirror far plane"}));
 return {png,colors:colors.size};
};
const screenshot=async(name)=>{
 await p.evaluate(()=>{
   const mask=document.createElement('style');mask.id='qa-mirror-mask';
   mask.textContent='#pause-menu,#hud,#touch-controls,#instruments,#hints{visibility:hidden!important}';
   document.head.append(mask);
 });
 try{
   await frame();
   return Buffer.from(await p.screenshot(out?{path:resolve(out,mode+'-'+name+'.png')}:{}));
 }finally{await p.evaluate(()=>document.getElementById('qa-mirror-mask')?.remove());}
};
function comparePausedWithAndWithoutMirror(on,off,near){
 const a=PNG.sync.read(on),b=PNG.sync.read(off);
 assert.deepEqual([a.width,a.height],[b.width,b.height]);
 const [x0,x1,y0]=near,loX=(x0+1)*a.width/2-22,hiX=(x1+1)*a.width/2+22,hiY=(1-y0)*a.height/2+18;
 let sceneCount=0,sceneDifferences=0,totalChange=0,mirrorDifferences=0;
 for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
   const k=(y*a.width+x)*4,d=Math.max(...[0,1,2].map(n=>Math.abs(a.data[k+n]-b.data[k+n])));
   if(x>=loX&&x<=hiX&&y<=hiY){if(d>9)mirrorDifferences++;continue;}
   sceneCount++;totalChange+=d;if(d>9)sceneDifferences++;
 }
 const proof={sceneDiffPct:sceneDifferences/sceneCount,sceneMeanRgbDelta:totalChange/sceneCount,mirrorDifferences};
 assert.ok(mirrorDifferences>90&&proof.sceneDiffPct<.015&&proof.sceneMeanRgbDelta<.8,JSON.stringify(proof));
 return proof;
}
function bounds(shot){
 const [x0,x1,y0,y1]=shot.bounds;
 assert.ok(x0>=-.96&&x1<=.96&&y0>=.13&&y1<.93,JSON.stringify(shot.bounds));
 if(mobile)assert.ok(x1<0,'RHD mirror should sit left of the driver, without crossing the road axis');
 else assert.ok(x0>0,'LHD mirror should sit right of the driver, without crossing the road axis');
 return shot.bounds;
}
await p.evaluateOnNewDocument(()=>{
 if(!localStorage.getItem('north-drive.preferences.v1')){
   localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'balanced',reducedMotion:true}));
   localStorage.setItem('north-drive.camera','cockpit');
 }
});
await p.setRequestInterception(true);
p.on('request',async request=>{
 const path=new URL(request.url()).pathname;
 if(!['/src/rear-view-mirror.js','/src/render.js','/src/main.js'].includes(path))return request.continue();
 try{
   let s=await(await fetch(request.url())).text(),original=s;
   if(path==='/src/main.js')s+='\nwindow.qaMirrorStatus=()=>view.getDiagnostics();window.qaMirrorPixels=()=>view.qaMirrorPixels();';
   if(path==='/src/render.js')s=s.replace('return {frame,redrawLastRoadFrame','return {frame,qaMirrorPixels:rearMirror.qaPixels,redrawLastRoadFrame');
   if(path==='/src/rear-view-mirror.js'){
     s=s.replace(' function update({enabled,drive,cabin,id,cfg,viewer,elapsed}){',
       ' let qaViewer;function update({enabled,drive,cabin,id,cfg,viewer,elapsed}){qaViewer=viewer;');
     s=s.replace(' return {update,release,reset,diagnostics};',`
       function qaPixels(){
         if(!target||!assembly.group.visible)return null;
         const pixels=new Uint8Array(target.width*target.height*4),corners=[];
         renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels);
         for(const x of [-mount.width/2,mount.width/2])for(const y of [-mount.height/2,mount.height/2]){
           const p=assembly.panel.localToWorld(new T.Vector3(x,y,0)).project(qaViewer);
           corners.push([p.x,p.y]);
         }
         return {width:target.width,height:target.height,pixels:Array.from(pixels),
           bounds:[Math.min(...corners.map(v=>v[0])),Math.max(...corners.map(v=>v[0])),
             Math.min(...corners.map(v=>v[1])),Math.max(...corners.map(v=>v[1]))]};
       }
       return {update,release,reset,diagnostics,qaPixels};
     `);
   }
   assert.notEqual(s,original,'dev hook did not match '+path);
   return request.respond({status:200,contentType:'text/javascript',body:s});
 }catch(e){errors.push(String(e));return request.abort();}
});
try{
 await p.goto(url,{waitUntil:'domcontentloaded'});await el('#start');
 await config('menu');assert.equal(await p.$eval('#setting-rear-view-mirror',e=>e.checked),false);await close('menu');
 await p.select('#season-select',process.env.QA_RAIN==='1'?'summer-rain':'summer');
 if(mobile){
   await tap('#menu-garage');await state('garage');await tap('[data-vehicle="jzx100"]');await tap('#garage-start');
 }else await tap('#start');
 await state('driving');await pause();await frame();
 assert.deepEqual((await mirror()).size,null);await screenshot('default-off');
 await config('pause');await tap('#setting-rear-view-mirror');await close('paused');
 assert.equal((await mirror()).size,null);await resume();
 await wait(()=>window.qaMirrorStatus().mirror.active);
 const info=await mirror(),rear=await p.evaluate(()=>window.qaMirrorStatus().cockpit);
 assert.equal(info.vehicle,mobile?'jzx100':'e34');assert.equal(rear.driverSide,mobile?'right':'left');
 assert.deepEqual(info.size,mobile?[160,46]:[224,64]);assert.ok(info.drawCalls>0&&info.triangles>0);
 const lowSpeed=await rgba(),wide=bounds(lowSpeed);
 if(mobile){
   const point=await(await el('[data-input="throttle"]')).clickablePoint();
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
 }else await p.keyboard.down('w');
 await wait(()=>+document.getElementById('speed').textContent>=15&&document.getElementById('distance').textContent!=='0,00');
 if(mobile)await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await p.keyboard.up('w');
 await pause();const before=await rgba(),passed=(await mirror()).rendered,proof=measure(before);bounds(before);
 assert.notDeepEqual(before.pixels,lowSpeed.pixels,'real scene changes as car moves');
 await frame();assert.equal((await mirror()).rendered,passed);assert.deepEqual((await rgba()).pixels,before.pixels);
 if(out){
   await writeFile(resolve(out,mode+'-mirror-render-target.png'),PNG.sync.write(proof.png));
   await screenshot('cockpit-100');
 }
 await config('pause');await tap('#tab-camera');
 await p.$eval('#setting-cockpit-fov',e=>{e.value='85';e.dispatchEvent(new Event('input',{bubbles:true}));});
 await close('paused');await resume();await wait(n=>window.qaMirrorStatus().mirror.rendered>n,passed);await pause();
 const small=await rgba(),narrow=bounds(small),withMirror=await screenshot('cockpit-85');
 await config('pause');await tap('#setting-rear-view-mirror');await close('paused');
 const withoutMirror=await screenshot('cockpit-85-off');
 const frontStable=comparePausedWithAndWithoutMirror(withMirror,withoutMirror,narrow);
 assert.equal((await mirror()).size,null);
 await config('pause');await tap('#setting-rear-view-mirror');await close('paused');await resume();
 await wait(()=>window.qaMirrorStatus().mirror.active);
 await pause();
 if(!mobile){
   await resume();
   await p.evaluate(()=>{
     const canvas=document.getElementById('scene'),ctx=canvas.getContext('webgl2'),ext=ctx.getExtension('WEBGL_lose_context');
     if(!ext)throw Error('Missing WEBGL_lose_context');window.qaRestoreGraphics=()=>ext.restoreContext();ext.loseContext();
   });
   await state('unsupported');const previous=(await mirror()).rendered;
   await p.evaluate(()=>window.qaRestoreGraphics());await state('paused');await frame();assert.equal((await mirror()).size,null);
   await resume();await wait(n=>window.qaMirrorStatus().mirror.rendered>n&&window.qaMirrorStatus().mirror.active,previous);await pause();
 }
 await config('pause');await p.select('#setting-quality','low');assert.equal(await p.$eval('#setting-rear-view-mirror',e=>e.disabled),true);
 assert.equal((await mirror()).size,null);await close('paused');await screenshot('low-off');
 await config('pause');await p.select('#setting-quality','balanced');
 assert.equal(await p.$eval('#setting-rear-view-mirror',e=>e.checked&&!e.disabled),true);await close('paused');await resume();
 await wait(()=>window.qaMirrorStatus().mirror.active);await tap('#camera');await wait(()=>window.qaMirrorStatus().mirror.size===null);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({mode,vehicle:info.vehicle,side:rear.driverSide,target:info.size,wide,narrow,
   calls:info.drawCalls,triangles:info.triangles,colors:proof.colors,frontStable,contextRestored:!mobile,errors}));
}finally{await b.close();}
