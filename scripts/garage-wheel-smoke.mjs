/*
 Stage 4b: real WebGL rim comparisons and garage storage, run against Vite DEV.
 npm install --prefix /tmp/nd-qa-rims puppeteer-core @sparticuz/chromium
 QA_DEPS=/tmp/nd-qa-rims QA_SCREENSHOTS=/tmp node scripts/garage-wheel-smoke.mjs http://127.0.0.1:5173/
*/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {GARAGE_KEY} from '../src/garage.js';

const requireQA=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-rims','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const origin=new URL(process.argv[2]??'http://127.0.0.1:5173/');
const fixture=new URL('__ndqa_wheels.html',origin).href;
const output=process.env.QA_SCREENSHOTS;
if(output)await mkdir(output,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const errors=[];
const selector='#garage-wheel-style';
const value=p=>p.$eval(selector,e=>e.value);
const snapshot=p=>p.evaluate((key)=>JSON.parse(localStorage.getItem(key)),GARAGE_KEY);
const ready=(p,id)=>p.waitForSelector(id,{visible:true,timeout:30000});
const changed=(p,style)=>p.waitForFunction(next=>document.querySelector('#drive').dataset.wheelStyle===next,
  {timeout:30000,polling:150},style);

try{
 const main=await browser.newPage();
 main.on('pageerror',e=>errors.push(e.message));
 await main.setViewport({width:980,height:590,deviceScaleFactor:1});
 await main.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await main.evaluateOnNewDocument(key=>{
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({vehicle:'f90',paint:{f90:'ruby'}}));
 },GARAGE_KEY);
 await main.goto(origin.href,{waitUntil:'domcontentloaded'});
 await ready(main,'#menu-garage');
 await main.click('#menu-garage');
 await ready(main,selector);
 assert.equal(await value(main),'factory','migration uses factory rims');
 assert.equal(await main.$eval('#garage-color',e=>e.value),'ruby','migration leaves previous paint intact');
 if(output){
   await main.click('#garage-zoom-in');await main.click('#garage-zoom-in');
   await main.screenshot({path:resolve(output,'f90-rims-factory.png')});
 }
 await main.select(selector,'mesh');
 await changed(main,'mesh');
 assert.equal((await snapshot(main)).wheels.f90,'mesh');
 if(output)await main.screenshot({path:resolve(output,'f90-rims-mesh.png')});
 await main.click('#garage-vehicles [data-vehicle="e34"]');
 assert.equal(await value(main),'factory');
 await main.select(selector,'split');
 await changed(main,'split');
 await main.click('#garage-vehicles [data-vehicle="f90"]');
 assert.equal(await value(main),'mesh');
 const saved=await snapshot(main);
 assert.deepEqual(saved.wheels,{e34:'split',f90:'mesh'});
 assert.equal(saved.paint.f90,'ruby');
 await main.reload({waitUntil:'domcontentloaded'});
 await ready(main,'#menu-garage');
 await main.click('#menu-garage');
 await ready(main,selector);
 assert.equal(await value(main),'mesh','reloading restores the chosen rims');
 if(output){
   await main.select(selector,'split');
   await changed(main,'split');
   await main.click('#garage-zoom-in');await main.click('#garage-zoom-in');
   await main.screenshot({path:resolve(output,'f90-rims-split.png')});
   await main.select(selector,'mesh');
 }
 await main.click('#garage-start');
 await main.waitForFunction(()=>document.querySelector('#drive').dataset.state==='driving'&&
   document.querySelector('#drive').dataset.wheelStyle==='mesh',{timeout:30000,polling:150});
 await main.close();

 const scenePage=await browser.newPage();
 scenePage.on('pageerror',e=>errors.push(e.message));
 await scenePage.setViewport({width:820,height:490,deviceScaleFactor:1});
 await scenePage.setRequestInterception(true);
 scenePage.on('request',r=>r.url()===fixture?r.respond({
   status:200,contentType:'text/html',
   body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><canvas width="800" height="465"></canvas>'
 }):r.continue());
 await scenePage.goto(fixture,{waitUntil:'domcontentloaded'});
 const comparisons=await scenePage.evaluate(async ()=>{
   const [{createView},{createCar}]=await Promise.all([import('./src/render.js'),import('./src/physics.js')]);
   const canvas=document.querySelector('canvas'),view=createView(canvas,{quality:'balanced',reducedMotion:true});
   const gl=canvas.getContext('webgl2');
   if(!gl)throw Error('Missing WebGL2 context');
   const state=createCar('f90'), orbit={yaw:1.55,pitch:.16,zoom:5.72,lights:false};
   const capture=style=>{
      view.setVehicle('f90',0x773438,style);
      view.frame(state,'chase',0,1/60,false,orbit);
      if(view.getDiagnostics().garage.wheelStyle!==style)throw Error('wheel style missing from preview rig');
      const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,rgb=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgb);
      return rgb;
   };
   const f=capture('factory'),m=capture('mesh'),s=capture('split'),restored=capture('factory');
   const difference=(a,b)=>{
     let n=0;
     for(let i=0;i<a.length;i+=4) if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>15)n++;
     return n;
   };
   view.setVehicle('f90',0x773438,'mesh');
   view.frame(state,'chase',0,1/60,false);
   return {factoryMesh:difference(f,m),factorySplit:difference(f,s),meshSplit:difference(m,s),
     restoreDelta:difference(f,restored),drive:view.getDiagnostics()};
 });
 assert.ok(comparisons.factoryMesh>250&&comparisons.factorySplit>250&&comparisons.meshSplit>250,
   'same camera, model and paint show distinct rim pixels');
 assert.equal(comparisons.restoreDelta,0,'factory appearance restores exactly');
 assert.ok(comparisons.drive.chunks.length>=4,'drive scene resumed');
 assert.equal(comparisons.drive.wheelStyle,'mesh','same wheels remain fitted on track');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({persisted:saved.wheels,...comparisons}));
}finally{await browser.close();}
