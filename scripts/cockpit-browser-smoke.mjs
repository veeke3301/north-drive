/*
 Stage 4b production cockpit smoke. Serve built dist at /north-drive/ first.
 QA_DEPS=/tmp/nd-qa-tools QA_SCREENSHOTS=/tmp node scripts/cockpit-browser-smoke.mjs http://127.0.0.1:4173/north-drive/
 Optional QA_PROFILE=desktop or mobile.
*/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { VEHICLES, getVehicle } from '../src/vehicles.js';

const requireQA=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=process.argv[2]??'http://127.0.0.1:4173/north-drive/';
const screenshotDir=process.env.QA_SCREENSHOTS;
if(screenshotDir)await mkdir(screenshotDir,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const visible=(p,s)=>p.waitForSelector(s,{visible:true,timeout:25000});
const head=(p)=>p.$eval('#drive',e=>({state:e.dataset.state,vehicle:e.dataset.vehicle,wheelStyle:e.dataset.wheelStyle}));
const camera=(p)=>p.$eval('#camera',e=>e.dataset.view);
const wstate=(p,state)=>p.waitForFunction(v=>document.querySelector('#drive')?.dataset.state===v,{timeout:16000,polling:150},state);
const wcam=(p,mode)=>p.waitForFunction(v=>document.querySelector('#camera')?.dataset.view===v,{timeout:16000,polling:150},mode);
const speed=(p,n)=>p.waitForFunction(x=>Number(document.querySelector('#speed')?.textContent)>=x,{timeout:20000,polling:150},n);
const digits=(p,s)=>p.$eval(s,e=>Number(e.textContent.trim()));
async function draws(p){
  const before=await p.evaluate(()=>window.__ndCockpitSmoke.draws);
  await p.waitForFunction(n=>window.__ndCockpitSmoke.draws>n+18,{timeout:20000,polling:150},before);
}
async function shot(p,label){
  await draws(p);
  if(screenshotDir)await p.screenshot({path:resolve(screenshotDir,label+'.png')});
}
async function openCar(p,id,mobile=false){
  const press=async s=>{await visible(p,s);return mobile?p.tap(s):p.click(s);};
  await press('#menu-garage');
  await wstate(p,'garage');
  await press('#garage-vehicles [data-vehicle="'+id+'"]');
  await p.waitForFunction(v=>document.querySelector('#garage-panel')?.dataset.vehicle===v,{timeout:16000,polling:150},id);
  assert.equal((await head(p)).vehicle,id);
  await press('#garage-start');
  await wstate(p,'driving');
  assert.equal((await head(p)).vehicle,id);
}
async function setup(p){
  await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{
    const state=window.__ndCockpitSmoke={draws:0,pointers:[]};
    for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const original=WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name]=function(...args){state.draws++;return original.apply(this,args);};
    }
    document.addEventListener('pointerdown',e=>{
      const match=e.target?.closest?.('[data-input]');
      if(match)state.pointers.push({id:e.pointerId,name:match.dataset.input,trusted:e.isTrusted,type:e.pointerType});
    },true);
  });
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const result=await p.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(result?.status(),200);
  await visible(p,'#start');
  return errors;
}
try{
 if(process.env.QA_PROFILE!=='mobile'){
  const desktop=await browser.newPage();
  await desktop.setViewport({width:1100,height:640,deviceScaleFactor:1});
  const errors=await setup(desktop);
  for(const {id,idleRpm} of VEHICLES){
    await openCar(desktop,id);
    for(let i=0;i<2&&await camera(desktop)!=='chase';i++)await desktop.keyboard.press('c');
    await wcam(desktop,'chase');
    assert.ok(Math.abs((await digits(desktop,'#rpm'))-idleRpm)<=18,'dashboard starts with selected engine');
    await desktop.keyboard.press('c');
    await wcam(desktop,'cockpit');
    await desktop.keyboard.down('w');
    await speed(desktop,12);
    await desktop.keyboard.up('w');
    await shot(desktop,'cockpit-'+id);
    assert.ok(await digits(desktop,'#rpm')>=idleRpm);
    await desktop.click('#camera');
    await wcam(desktop,'hood');
    if(id==='e34')await shot(desktop,'hood-e34');
    await desktop.click('#camera');
    await wcam(desktop,'chase');
    await desktop.click('#pause');
    await wstate(desktop,'paused');
    await desktop.click('#exit');
    await wstate(desktop,'menu');
    console.log('desktop '+id+': real drive, dashboard, chase/cockpit hotkey and button both passed');
  }
  assert.deepEqual(errors,[]);
  await desktop.evaluate(()=>localStorage.removeItem('north-drive.garage.v1'));
  await desktop.close();
 }
 if(process.env.QA_PROFILE!=='desktop'){
  const mobile=await browser.newPage();
  await mobile.setViewport({width:740,height:390,deviceScaleFactor:1,hasTouch:true,isMobile:true,isLandscape:true});
  const errors=await setup(mobile);
  await openCar(mobile,'jzx100',true);
  assert.ok(Math.abs((await digits(mobile,'#rpm'))-getVehicle('jzx100').idleRpm)<=18);
  await mobile.tap('#camera');
  await wcam(mobile,'cockpit');
  const gas=await visible(mobile,'[data-input=throttle]'), turn=await visible(mobile,'[data-input=right]');
  const [gp,tp]=await Promise.all([gas.clickablePoint(),turn.clickablePoint()]);
  const input=await mobile.createCDPSession();
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...gp,id:1}]});
  await speed(mobile,9);
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...gp,id:1},{...tp,id:2}]});
  await shot(mobile,'mobile-cockpit-jzx100');
  await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const touches=await mobile.evaluate(()=>window.__ndCockpitSmoke.pointers);
  for(const name of ['throttle','right'])assert.ok(touches.some(e=>e.name===name&&e.trusted&&e.type==='touch'));
  await mobile.tap('#camera');
  await wcam(mobile,'hood');
  await shot(mobile,'mobile-hood-jzx100');
  await mobile.tap('#camera');
  await wcam(mobile,'chase');
  assert.deepEqual(errors,[]);
  console.log('mobile JZX100: right-hand cabin route captured, native gas/steer and camera button passed',JSON.stringify(touches));
  await mobile.close();
 }
}finally{await browser.close();}
