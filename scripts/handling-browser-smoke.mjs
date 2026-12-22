/*
 Real browser input + live software telemetry, intended for a local Vite DEV URL.
 The telemetry bridge is appended by this test to the dev-served main module only;
 it does not exist in the game source or bundled release.
 QA_DEPS=/tmp/nd-qa-tools node scripts/handling-browser-smoke.mjs http://127.0.0.1:5173/
 QA_BASELINE=1 records old behavior without enforcing updated stability thresholds.
*/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';

const requireQA=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=new URL(process.argv[2]??'http://127.0.0.1:5173/');
const shots=process.env.QA_SCREENSHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const ready=(p,id)=>p.waitForSelector(id,{visible:true,timeout:25000});
const telemetry=p=>p.evaluate(()=>window.__handlingQa.car());
const slip=c=>Math.atan2(Math.abs(c.vy),Math.abs(c.v))*180/Math.PI;
const state=(p,s)=>p.waitForFunction(v=>document.querySelector('#drive')?.dataset.state===v,{timeout:16000,polling:150},s);
const gameTime=(p,t)=>p.waitForFunction(v=>window.__handlingQa?.car().time>=v,{timeout:22000,polling:60},t);
const speed=(p,v)=>p.waitForFunction(x=>window.__handlingQa?.car().speed>=x,{timeout:30000,polling:70},v);
const view=(p,id)=>p.waitForFunction(v=>document.querySelector('#camera')?.dataset.view===v,{timeout:16000,polling:150},id);
try{
 for(const mobile of [false,true]){
   if(process.env.QA_PROFILE&&process.env.QA_PROFILE!==(mobile?'mobile':'desktop'))continue;
   const page=await browser.newPage();
   await page.setViewport({width:mobile?740:1000,height:mobile?390:580,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.evaluateOnNewDocument(()=>{
     if(!localStorage.getItem('north-drive.preferences.v1')){
       localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',reducedMotion:true}));
     }
     window.__ndTouchLog=[];
     document.addEventListener('pointerdown',e=>{
       const label=e.target?.closest?.('[data-input]')?.dataset.input;
       if(label)window.__ndTouchLog.push({id:e.pointerId,label,trusted:e.isTrusted,type:e.pointerType});
     },true);
   });
   await page.setRequestInterception(true);
   page.on('request',async request=>{
     const src=new URL(request.url());
     if(src.origin===url.origin&&src.pathname.endsWith('/src/main.js')){
       try{
         const res=await fetch(src);
         await request.respond({status:res.status,contentType:'text/javascript',
           body:(await res.text())+'\nwindow.__handlingQa={car:()=>({...car})};\n'});
       }catch{await request.abort();}
     }else await request.continue();
   });
   await page.goto(url.href,{waitUntil:'domcontentloaded'});
   await ready(page,'#start');
   await page.waitForFunction(()=>window.__handlingQa?.car().time===0,{timeout:16000,polling:150});
   if(mobile)await page.tap('#start');else await page.click('#start');
   await state(page,'driving');
   const cdp=await page.createCDPSession();
   const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   let gas=null,right=null;
   if(mobile){
     const [a,b]=await Promise.all([ready(page,'[data-input=throttle]'),ready(page,'[data-input=right]')]);
     gas={...(await a.clickablePoint()),id:1};
     right={...(await b.clickablePoint()),id:2};
     await touch('touchStart',[gas]);
   }else await page.keyboard.down('w');
   await speed(page,43);
   const entered=await telemetry(page);
   if(mobile)await touch('touchStart',[gas,right]);else await page.keyboard.down('d');
   await gameTime(page,entered.time+.75);
   const turned=await telemetry(page);
   if(mobile)await touch('touchEnd',[]);else{
     await page.keyboard.up('d');await page.keyboard.up('w');
   }
   await gameTime(page,turned.time+1.15);
   const released=await telemetry(page);
   if(!process.env.QA_BASELINE){
     assert.ok(turned.steer>.9&&Math.abs(released.steer)<.03,'real steering applies and springs back');
     assert.ok(Math.abs(turned.yaw-entered.yaw)>.04,'normal steering actually turns the car');
     assert.ok(released.s>entered.s+5&&released.v>7,'after turning, the car still drives forwards');
     assert.ok(slip(released)<8&&Math.abs(released.omega)<.18,'ordinary steering releases rather than continuing to spin');
   }
   if(mobile){
     const inputs=await page.evaluate(()=>window.__ndTouchLog);
     assert.ok(inputs.filter(p=>p.trusted&&p.type==='touch'&&['throttle','right'].includes(p.label)).length>=2);
     await page.tap('#camera');
   }else await page.keyboard.press('c');
   await view(page,'cockpit');
   if(shots)await page.screenshot({path:resolve(shots,'handling-'+(mobile?'mobile':'desktop')+'.png')});
   if(mobile)await page.tap('#camera');else await page.click('#camera');
   await view(page,'hood');
   if(mobile)await page.tap('#camera');else await page.click('#camera');
   await view(page,'chase');
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({profile:mobile?'mobile':'desktop',enteredKph:entered.speed,turnedSlip:slip(turned),releasedSlip:slip(released),releasedKph:released.speed,steerReleased:released.steer,yawReleased:released.omega,distanceProgress:released.s-entered.s}));
   await page.close();
 }
}finally{await browser.close();}
