/*
 Real WebGL driver-hand fixture on Vite developer server.
 QA_DEPS=/tmp/nd-qa-tools QA_SCREENSHOTS=/tmp node scripts/driver-hands-render-smoke.mjs http://127.0.0.1:5173/
*/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
const local=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(local.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const origin=new URL(process.argv[2]??'http://127.0.0.1:5173/');
const fixture=new URL('__ndqa_driver_hands.html',origin).href;
const output=process.env.QA_SCREENSHOTS;
if(output)await mkdir(output,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const changes=(a,b)=>a.reduce((n,x,i)=>n+(Math.abs(x-b[i])>5),0);
const displacement=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
try{
 for(const mobile of [false,true]){
   const page=await browser.newPage();
   await page.setViewport({width:mobile?740:1100,height:mobile?390:640,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.setRequestInterception(true);
   page.on('request',r=>r.url()===fixture?r.respond({
     status:200,contentType:'text/html',
     body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}canvas{width:100vw;height:100dvh;display:block}</style><canvas></canvas>'
   }):r.continue());
   await page.goto(fixture,{waitUntil:'domcontentloaded'});
   await page.evaluate(async ()=>{
     const [{createView},{createCar}]=await Promise.all([import('./src/render.js'),import('./src/physics.js')]);
     const canvas=document.querySelector('canvas'),view=createView(canvas,{quality:'balanced',reducedMotion:true});
     const gl=canvas.getContext('webgl2');
     if(!gl)throw Error('Missing native WebGL 2 context');
     const sample=()=>{
       const w=gl.drawingBufferWidth,h=Math.ceil(gl.drawingBufferHeight*.66);
       const color=new Uint8Array(w*h*4),result=[];
       gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,color);
       for(let u=.16;u<.95;u+=.014){
         for(let v=.045;v<.63;v+=.016){
           const p=(Math.floor(u*w)+w*Math.floor(v*gl.drawingBufferHeight))*4;
           result.push(color[p],color[p+1],color[p+2]);
         }
       }
       return result;
     };
     let clock=0,car;
     window.resetFixture=id=>{view.setVehicle(id,0x86959b);car=createCar(id);view.frame(car,'chase',clock,.016,false)};
     window.driveFixture=(next={},frames=1,mode='cockpit')=>{
       Object.assign(car,next);
       for(let i=0;i<frames;i++){clock+=.020;car.time+=.020;view.frame(car,mode,clock,.020,false);}
       return {diag:structuredClone(view.getDiagnostics()),pixels:sample()};
     };
     // Keep the native drawing surface readable by Puppeteer between steps.
     const render=view.frame;
     window.saveFrameOnNextPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>{
       render(car,'cockpit',clock,0,false);resolve(true);
     }));
   });
   const drive=(next,frames,mode)=>page.evaluate((...args)=>window.driveFixture(...args),next,frames,mode);
   const screenshot=async id=>{if(output){await page.evaluate(()=>window.saveFrameOnNextPaint());await page.screenshot({path:resolve(output,id+'.png')});}};
   for(const id of mobile?['jzx100']:['e34','f90','w212']){
     await page.evaluate(id=>window.resetFixture(id),id);
     const idle=await drive({},6),steering=await drive({steer:.60},6);
     assert.equal(idle.diag.cockpit.driverHands.mode,'wheel');
     const a=idle.diag.cockpit.driverHands,b=steering.diag.cockpit.driverHands;
     assert.ok(b.steering<-.8 && b.grip.every((x,i)=>displacement(x,a.grip[i])>.10));
     assert.ok(changes(idle.pixels,steering.pixels)>45);
     if(id!=='w212')await screenshot(id+'-steering');
     const reachingFrom=await drive({steer:id==='jzx100'?.35:-.35},6);
     const grip=reachingFrom.diag.cockpit.driverHands.grip;
     const gear=await drive({gear:2},10),shift=gear.diag.cockpit.driverHands;
     assert.equal(shift.mode,'gear');assert.ok(shift.selectorReach>.93);
     const shiftedSide=id==='jzx100'?0:1,brakeSide=id==='w212'?0:shiftedSide;
     assert.ok(displacement(shift.grip[shiftedSide],grip[shiftedSide])>.12);
     assert.ok(displacement(shift.grip[1-shiftedSide],grip[1-shiftedSide])<.001);
     if(id==='e34')await screenshot(id+'-shifting');
     assert.ok(changes(gear.pixels,reachingFrom.pixels)>16,`Visible gear movement: ${changes(gear.pixels,reachingFrom.pixels)}`);
     const brake=await drive({driftBlend:.95},12),park=brake.diag.cockpit.driverHands;
     assert.equal(park.mode,'brake');assert.ok(park.brakeReach>.95 && Math.abs(park.control)>.15);
     assert.ok(displacement(park.grip[brakeSide],grip[brakeSide])>.12);
     if(id!=='w212')await screenshot(id+'-handbrake');
     assert.ok(changes(brake.pixels,reachingFrom.pixels)>25,`Visible brake movement: ${changes(brake.pixels,reachingFrom.pixels)}`);
     const released=await drive({driftBlend:0},16);
     assert.deepEqual(released.diag.cockpit.driverHands.grip,grip);
     const chase=await drive({},4,'chase');
     assert.ok(!chase.diag.cockpit);
     const back=await drive({},4);
     assert.equal(back.diag.cockpit.driverHands.mode,'wheel');
     console.log(id,JSON.stringify({mobile,steering:b.steering,rimChange:changes(idle.pixels,steering.pixels),
       gearChange:changes(gear.pixels,reachingFrom.pixels),brakeChange:changes(brake.pixels,reachingFrom.pixels),parkLever:park.control}));
   }
   assert.deepEqual(errors,[]);
   await page.close();
 }
}finally{await browser.close();}
