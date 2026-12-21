/*
 E34 production geometry smoke through Vite DEV using actual WebGL pixels.
 QA_DEPS=/tmp/nd-qa-tools node scripts/e34-fidelity-render-smoke.mjs http://127.0.0.1:5173/
*/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const req=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(req.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const origin=new URL(process.argv[2]??'http://127.0.0.1:5173/');
const fixture=new URL('__ndqa_e34_fidelity.html',origin).href;
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const difference=(a,b)=>a.pixels.reduce((n,x,i)=>n+Math.abs(x-b.pixels[i]),0);
const trim={length:4.720,width:1.751,height:1.392,wheelbase:2.761,frontTrack:1.474,rearTrack:1.496};

try{
 for(const mobile of [false,true]){
   const page=await browser.newPage();
   await page.setViewport({width:700,height:400,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
   await page.setRequestInterception(true);
   page.on('request',r=>r.url()===fixture?r.respond({
     status:200,contentType:'text/html',
     body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><canvas width="680" height="376"></canvas>'
   }):r.continue());
   await page.goto(fixture,{waitUntil:'domcontentloaded'});
   const result=await page.evaluate(async ()=>{
     const [{createView},{createCar}]=await Promise.all([import('./src/render.js'),import('./src/physics.js')]);
     const canvas=document.querySelector('canvas'),view=createView(canvas,{quality:'balanced',reducedMotion:true});
     const gl=canvas.getContext('webgl2');
     if(!gl)throw Error('Missing native WebGL 2 context');
     const sample=()=>{
       const color=new Uint8Array(4),result=[];
       for(let u=.16;u<.88;u+=.027){
         for(let v=.12;v<.87;v+=.027){
           gl.readPixels(Math.floor(u*gl.drawingBufferWidth),Math.floor(v*gl.drawingBufferHeight),1,1,gl.RGBA,gl.UNSIGNED_BYTE,color);
           result.push(color[0],color[1],color[2]);
         }
       }
       return result;
     };
     const car=createCar('e34'),base={yaw:2.33,pitch:.225,zoom:6.16,lights:false};
     const capture=(options={},rims='factory')=>{
       view.setVehicle('e34',0x86959b,rims);
       view.frame(car,'chase',0,1/60,false,{...base,...options});
       return {...view.getDiagnostics(),glError:gl.getError(),pixels:sample()};
     };
     const angles=[capture({yaw:Math.PI}),capture({yaw:Math.PI/2}),capture({yaw:0})];
     const mesh=capture({yaw:Math.PI/2},'mesh'),split=capture({yaw:Math.PI/2},'split');
     const restore=capture({yaw:Math.PI/2}),on=capture({yaw:Math.PI,lights:true});
     view.setVehicle('e34',0x86959b,'mesh');
     view.frame(car,'chase',1,1/60,false);
     const drive=view.getDiagnostics();
     Object.assign(car,{rpm:2400,speed:45,gear:2,steer:.42});
     view.frame(car,'cockpit',1.1,1/60,false);
     const cabin=view.getDiagnostics();
     return {angles,mesh,split,restore,on,drive,cabin};
   });
   const {angles,mesh,split,restore,on,drive,cabin}=result;
   for(const a of angles){
     assert.equal(a.garage.vehicle,'e34');
     assert.equal(a.garage.paintHex,0x86959b);
     assert.equal(a.garage.wheelStyle,'factory');
     for(const [key,value] of Object.entries(trim))assert.ok(Math.abs(a.garage.dimensions[key]-value)<.0015,'actual stock envelope/axle '+key);
     assert.ok(a.drawCalls>20&&a.triangles>400,'actual 3D geometry visible');
     assert.ok(new Set(a.pixels).size>30,'colorful framebuffer, not blank');
     assert.equal(a.glError,0);
   }
   for(let i=0;i<angles.length;i++){
     for(let j=i+1;j<angles.length;j++)assert.ok(difference(angles[i],angles[j])>2000,'front, side and rear are visibly different');
   }
   assert.ok(difference(angles[1],mesh)>300 && difference(angles[1],split)>300 && difference(mesh,split)>250,'actual E34 rim geometry visibly changes');
   assert.equal(difference(angles[1],restore),0,'E34 factory style restores exactly');
   assert.ok(on.garage.spots.every(n=>n>0)&&difference(angles[0],on)>100,'headlights work from front with real light sources');
   assert.ok(drive.chunks.length>=4&&drive.vehicle==='e34'&&drive.wheelStyle==='mesh'&&!drive.garage);
   assert.equal(cabin.cockpit.driverSide,'left');
   assert.equal(cabin.cockpit.rpm,2400);
   assert.equal(cabin.cockpit.speed,45);
   assert.equal(cabin.cockpit.gear,2);
   assert.ok(cabin.cockpit.steeringAngle<-.5);
   assert.deepEqual(errors.filter(s=>!s.includes('404')),[]);
   console.log(JSON.stringify({profile:mobile?'mobile':'desktop',dimensions:angles[0].garage.dimensions,
     views:angles.map(a=>[a.garage.yaw,a.drawCalls,a.triangles]),
     wheelPixels:[difference(angles[1],mesh),difference(angles[1],split),difference(mesh,split)],
     lights:[on.garage.spots,difference(angles[0],on)],drive:cabin.cockpit}));
   await page.close();
 }
}finally{await browser.close();}
