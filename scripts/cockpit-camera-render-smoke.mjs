/*
 Vite WebGL fixture, with optional comparison against a Vite server for 0.5.0.
 QA_DEPS=/tmp/nd-qa-tools QA_SCREENSHOTS=/tmp node scripts/cockpit-camera-render-smoke.mjs http://127.0.0.1:5173/ [baseline-url]
*/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';

const requireQA=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const updated=new URL(process.argv[2]??'http://127.0.0.1:5173/');
const baseline=process.argv[3]?new URL(process.argv[3]):null;
const output=process.env.QA_SCREENSHOTS;
if(output)await mkdir(output,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

async function check(origin,id,mobile,label){
 const page=await browser.newPage(),errors=[];
 await page.setViewport({width:mobile?740:1100,height:mobile?390:640,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
 page.on('pageerror',e=>errors.push(String(e)));
 try{
   await page.setRequestInterception(true);
   const fixture=new URL('__ndqa_cockpit_cam.html',origin).href;
   await page.on('request',async request=>{
     const src=new URL(request.url());
     if(src.href===fixture){
       return request.respond({status:200,contentType:'text/html',
         body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}canvas{width:100vw;height:100dvh;display:block}</style><canvas></canvas>'});
     }
     if(src.origin===origin.origin&&src.pathname.endsWith('/src/render.js')){
       try{
         const r=await fetch(src),raw=await r.text(),marker='return {frame,getDiagnostics';
         assert.ok(raw.includes(marker),'camera fixture response seam');
         return request.respond({status:r.status,contentType:'text/javascript',body:raw.replace(marker,
           'return {qaCamera:()=>({world:cam.position.toArray(),eye:cockpit.worldToLocal(cam.position.clone()).toArray(),fov:cam.fov,direction:cam.getWorldDirection(cam.position.clone()).toArray()}),frame,getDiagnostics')});
       }catch(e){errors.push(String(e));return request.abort();}
     }
     return request.continue();
   });
   await page.goto(fixture,{waitUntil:'domcontentloaded'});
   const trace=await page.evaluate(async ({id,mobile})=>{
     const [{createView},{createCar},{cabinSpec}]=await Promise.all([
       import('./src/render.js'),import('./src/physics.js'),import('./src/cabins.js')]);
     const canvas=document.querySelector('canvas'),season=mobile?'summer':'winter';
     const view=createView(canvas,{quality:'low',reducedMotion:false,season});
     if(!canvas.getContext('webgl2'))throw new Error('Expected WebGL 2');
     const car=createCar(id),seat=cabinSpec(id);
     view.setVehicle(id,0x8996a0);
     car.s=184;car.v=34;car.speed=122.4;car.rpm=4800; car.steer=mobile?-.27:.26;
     let time=0;
     const sample=()=>{const d=view.getDiagnostics();return {cam:view.qaCamera(),hands:d.cockpit?.driverHands,side:d.cockpit?.driverSide,origin:d.originIndex,s:car.s};};
     const render=(mode,n,dt=.07)=>{
       for(let i=0;i<n;i++){
         time+=dt;car.time+=dt;car.s+=car.v*dt;
         car.roll=.021*Math.sin(time*1.7);
         view.frame(car,mode,time,dt,false);
       }
       return sample();
     };
     const chase=render('chase',5);
     const entry=render('cockpit',1);
     const high=render('cockpit',13);
     window.photo=()=>new Promise(done=>requestAnimationFrame(()=>{
       view.frame(car,'cockpit',time,0,false);done();
     }));
     window.after=()=>{
       const chase=render('chase',4),back=render('cockpit',2);
       view.setSettings({quality:'low',reducedMotion:true});
       const calm=render('cockpit',4);
       return {chase,back,calm};
     };
     return {chase,entry,high,seat:[seat.driverX,seat.eyeY,seat.eyeZ],seatFov:seat.view};
   },{id,mobile});
   if(output){
     await page.evaluate(()=>window.photo());
     await page.screenshot({path:resolve(output,id+'-'+label+'-122kph.png')});
   }
   const after=await page.evaluate(()=>window.after());
   assert.deepEqual(errors,[]);
   return {...trace,after};
 }finally{await page.close();}
}

try{
 for(const [id,mobile] of [['e34',false],['jzx100',true]]){
   const next=await check(updated,id,mobile,'mounted');
   const {high,entry,seat,seatFov,after}=next;
   assert.equal(high.side,mobile?'right':'left');
   assert.equal(high.hands.mode,'wheel');
   assert.ok(Math.abs(high.hands.steering)>.28);
   for(const a of [entry,high,after.back,after.calm]){
     assert.ok(Math.abs(a.cam.eye[0]-seat[0])+Math.abs(a.cam.eye[2]-seat[2])<1e-6,'eye must stay at seat side and depth');
     assert.ok(Math.abs(a.cam.eye[1]-seat[1])<.022,'only local bob is allowed');
   }
   assert.ok(distance(after.calm.cam.eye,seat)<1e-6);
   assert.equal(after.calm.cam.fov,seatFov);
   assert.ok(high.cam.fov>seatFov);
   assert.ok(!next.chase.hands&&!after.chase.hands,'chase has no driver hands');
   assert.ok(distance(after.chase.cam.eye,seat)>4,'chase stays behind vehicle');
   const record={id,mobile,kph:122.4,eye:high.cam.eye,fov:high.cam.fov,calmFov:after.calm.cam.fov};
   if(baseline){
     const old=await check(baseline,id,mobile,'baseline');
     const lag=distance(old.high.cam.eye,seat);
     assert.ok(lag>.65,'baseline reproduces fast camera lag');
     assert.ok(distance(next.chase.cam.world,old.chase.cam.world)<1e-6,'before entering cockpit chase trajectory is unchanged');
     assert.ok(distance(after.chase.cam.world,old.after.chase.cam.world)<1e-6,'after using cockpit chase trajectory is unchanged');
     assert.ok(distance(next.chase.cam.direction,old.chase.cam.direction)<1e-6);
     assert.ok(distance(after.chase.cam.direction,old.after.chase.cam.direction)<1e-6);
     record.baselineLagM=lag;
   }
   console.log(JSON.stringify(record));
 }
}finally{await browser.close();}
