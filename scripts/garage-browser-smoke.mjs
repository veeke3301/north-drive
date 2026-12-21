/*
 Stage 4 Garage acceptance against compiled production /north-drive/ path.
 npm install --prefix /tmp/nd-qa-tools puppeteer-core @sparticuz/chromium
 QA_DEPS=/tmp/nd-qa-tools QA_SCREENSHOTS=/tmp node scripts/garage-browser-smoke.mjs http://127.0.0.1:4173/north-drive/
*/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { VEHICLES, getVehicle } from '../src/vehicles.js';
import { GARAGE_KEY } from '../src/garage.js';

const requireQA=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=process.argv[2]??'http://127.0.0.1:4173/north-drive/';
const screenshotDir=process.env.QA_SCREENSHOTS;
const releaseShots=new Set(['desktop-menu','garage-e34','garage-f90','garage-f90-ruby','mobile-garage-jzx100','mobile-driving-jzx100']);
if(screenshotDir)await mkdir(screenshotDir,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const visible=(p,sel)=>p.waitForSelector(sel,{visible:true,timeout:25000});
const hidden=(p,sel)=>p.waitForSelector(sel,{hidden:true,timeout:25000});
const read=(p,sel)=>p.$eval(sel,e=>e.textContent.trim());
const value=(p,sel)=>p.$eval(sel,e=>e.value);
const state=(p)=>p.$eval('#drive',e=>e.dataset.state);
const pressed=(p,sel)=>p.$eval(sel,e=>e.getAttribute('aria-pressed'));
const saved=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),GARAGE_KEY);
const testDraws=p=>p.waitForFunction(()=>window.__ndGarageTest?.draws>24,{timeout:35000,polling:150});
const profileSelector=id=>'#garage-vehicles [data-vehicle="'+id+'"]';
const orbitData=(p,key)=>p.$eval('#garage-orbit',(e,k)=>Number(e.dataset[k]),key);
const selectedDrive=p=>p.$eval('#drive',e=>e.dataset.vehicle);
async function record(p,label){
  const before=await p.evaluate(()=>window.__ndGarageTest.draws);
  await p.waitForFunction(n=>window.__ndGarageTest.draws>n+15,{timeout:35000,polling:150},before);
  if(screenshotDir&&(releaseShots.has(label)||process.env.QA_ALL_SHOTS==='1'))await p.screenshot({path:resolve(screenshotDir,label+'.png')});
}
async function screenshotClip(p){
  const [width,height]=await p.evaluate(()=>[innerWidth,innerHeight]);
  return p.screenshot({clip:{x:Math.round(width*.33),y:Math.round(height*.19),width:Math.round(width*.35),height:Math.round(height*.28)}});
}
async function open(p){
  await visible(p,'#menu-garage');
  await p.click('#menu-garage');
  await visible(p,'#garage-panel');
  assert.equal(await state(p),'garage');
  await testDraws(p);
}
async function selectCar(p,id){
  await visible(p,profileSelector(id));
  await p.click(profileSelector(id));
  assert.equal(await pressed(p,profileSelector(id)),'true');
  assert.equal(await read(p,'#garage-model-name'),getVehicle(id).name);
  assert.equal(Number((await read(p,'#garage-model-power')).replace(/\D/g,'')),getVehicle(id).powerHp);
  assert.equal(Number((await read(p,'#garage-model-weight')).replace(/\D/g,'')),getVehicle(id).mass);
  assert.equal((await saved(p))?.vehicle??'e34',id);
  assert.equal(await selectedDrive(p),id);
}
async function setup(p){
  await p.setCacheEnabled(false);
  await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await p.evaluateOnNewDocument(()=>{
    const state=window.__ndGarageTest={draws:0,audio:[],master:[],pointers:[],events:[]};
    for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const original=WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name]=function(...args){state.draws++;return original.apply(this,args);};
    }
    const audio=window.AudioContext||window.webkitAudioContext;
    if(audio){
      const ctxGain=audio.prototype.createGain;
      const seen=new WeakSet(),masters=new WeakSet(),target=AudioParam.prototype.setTargetAtTime;
      audio.prototype.createGain=function(...args){
        const result=ctxGain.apply(this,args);
        if(!seen.has(this)){seen.add(this);masters.add(result.gain);state.audio.push(this);}
        return result;
      };
      AudioParam.prototype.setTargetAtTime=function(num,...other){
        if(masters.has(this))state.master.push(num);
        return target.call(this,num,...other);
      };
    }
    for(const name of ['pointerdown','pointerup','click']){
      document.addEventListener(name,e=>{state.events.push({name,id:e.target?.closest?.('[id]')?.id,tag:e.target?.tagName,x:e.clientX,y:e.clientY,type:e.pointerType});},true);
    }
    document.addEventListener('pointerdown',e=>{
      const match=e.target?.closest?.('#garage-orbit');
      if(match)state.pointers.push({id:e.pointerId,type:e.pointerType,trusted:e.isTrusted});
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
  await record(desktop,'desktop-menu');
  await open(desktop);
  for(const car of VEHICLES){
    await selectCar(desktop,car.id);
    await record(desktop,'garage-'+car.id);
  }
  await selectCar(desktop,'f90');
  const beforePaint=await screenshotClip(desktop);
  await desktop.select('#garage-color','ruby');
  assert.equal(await value(desktop,'#garage-color'),'ruby');
  assert.equal((await saved(desktop)).paint.f90,'ruby');
  await record(desktop,'garage-f90-ruby');
  const afterPaint=await screenshotClip(desktop);
  assert.notDeepEqual(beforePaint,afterPaint,'paint change affects the rendered scene, not just its menu');
  // Drag over the upper showroom viewport, away from the info panels.
  const orbit=await desktop.$eval('#garage-orbit',e=>{
    const r=e.getBoundingClientRect();
    return {x:r.x+r.width*.55,y:r.y+r.height*.33};
  });
  const yaw=await orbitData(desktop,'yaw');
  await desktop.mouse.move(orbit.x,orbit.y);
  await desktop.mouse.down();
  await desktop.mouse.move(orbit.x+115,orbit.y+19,{steps:5});
  await desktop.mouse.up();
  await record(desktop,'garage-f90-orbit');
  const afterOrbit=await screenshotClip(desktop);
  assert.ok(Math.abs((await orbitData(desktop,'yaw'))-yaw)>.25,'desktop drag changes live yaw');
  assert.notDeepEqual(afterPaint,afterOrbit,'orbit drag changes the rendered view');
  const zoom=await orbitData(desktop,'zoom');
  await desktop.click('#garage-zoom-in');
  assert.ok(await orbitData(desktop,'zoom')<zoom);
  await record(desktop,'garage-f90-zoom');
  assert.notDeepEqual(afterOrbit,await screenshotClip(desktop),'zoom changes the rendered view');
  const beforeLights=await screenshotClip(desktop);
  await desktop.click('#garage-lights');
  assert.equal(await pressed(desktop,'#garage-lights'),'true');
  await record(desktop,'garage-f90-lights');
  assert.notDeepEqual(beforeLights,await screenshotClip(desktop),'the light toggle affects rendered pixels');
  await desktop.click('#garage-engine');
  assert.equal(await pressed(desktop,'#garage-engine'),'true');
  await desktop.waitForFunction(()=>window.__ndGarageTest.audio.some(c=>c.state==='running')&&window.__ndGarageTest.master.some(v=>v>0),{timeout:10000});
  await desktop.click('#garage-engine');
  assert.equal(await pressed(desktop,'#garage-engine'),'false');
  await desktop.waitForFunction(()=>window.__ndGarageTest.master.at(-1)===0,{timeout:10000});
  await desktop.click('#garage-back');
  await hidden(desktop,'#garage-panel');
  assert.equal(await state(desktop),'menu');

  await desktop.reload({waitUntil:'domcontentloaded'});
  await open(desktop);
  assert.equal(await read(desktop,'#garage-model-name'),getVehicle('f90').name);
  assert.equal(await value(desktop,'#garage-color'),'ruby','selected car and its custom paint persist through reload');
  await selectCar(desktop,'priora');
  assert.notEqual(await value(desktop,'#garage-color'),'ruby','one vehicle custom paint does not replace another');
  await desktop.click('#garage-start');
  await hidden(desktop,'#garage-panel');
  assert.equal(await state(desktop),'driving');
  assert.equal(await selectedDrive(desktop),'priora');
  const currentRpm=Number(await read(desktop,'#rpm'));
  assert.ok(Math.abs(currentRpm-getVehicle('priora').idleRpm)<=12,'drive starts with the selected vehicle’s actual idle RPM');
  await desktop.keyboard.down('w');
  await desktop.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>=7,{timeout:25000,polling:150});
  await desktop.keyboard.up('w');
  await record(desktop,'driving-priora');
  await desktop.click('#pause');
  await desktop.click('#restart');
  assert.ok(Math.abs(Number(await read(desktop,'#rpm'))-getVehicle('priora').idleRpm)<=12,'restart preserves the selected vehicle');
  assert.deepEqual(errors,[]);
  console.log('desktop: all five distinct models, visible paint/orbit/zoom/light, WebAudio engine, selected drive and persistence passed');
  await desktop.evaluate(()=>localStorage.removeItem('north-drive.garage.v1'));
  await desktop.close();
 }
 if(process.env.QA_PROFILE!=='desktop'){
  const mobile=await browser.newPage();
  await mobile.setViewport({width:740,height:390,deviceScaleFactor:1,hasTouch:true,isMobile:true,isLandscape:true});
  const mobileErrors=await setup(mobile);
  await open(mobile);
  await selectCar(mobile,'jzx100');
  await record(mobile,'mobile-garage-jzx100');
  const beforeTouch=await screenshotClip(mobile);
  const yawM=await orbitData(mobile,'yaw');
  const pointer=await mobile.$eval('#garage-orbit',e=>{
    const r=e.getBoundingClientRect();
    return {x:Math.round(r.x+r.width*.49),y:Math.round(r.y+r.height*.31),id:1};
  });
  const touch=await mobile.createCDPSession();
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pointer]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...pointer,x:pointer.x+85}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await record(mobile,'mobile-garage-jzx100-orbit');
  const points=await mobile.evaluate(()=>window.__ndGarageTest.pointers);
  assert.ok(Math.abs((await orbitData(mobile,'yaw'))-yawM)>.25,'native touch changes live yaw');
  assert.ok(points.some(x=>x.type==='touch'&&x.trusted),'responsive garage receives a native touch');
  assert.notDeepEqual(beforeTouch,await screenshotClip(mobile),'native touch changes the showroom viewpoint');
  await mobile.tap('#garage-start');
  await mobile.waitForFunction(()=>document.querySelector('#drive')?.dataset.state==='driving',{timeout:8500,polling:150}).catch(async cause=>{
    const evidence=await mobile.evaluate(()=>{
      const e=document.querySelector('#garage-start'),r=e.getBoundingClientRect();
      return {bounds:[r.x,r.y,r.width,r.height],atCenter:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML?.slice(0,160),events:window.__ndGarageTest.events.slice(-8)};
    });
    throw new Error('Garage start did not enter driving: '+JSON.stringify(evidence),{cause});
  });
  assert.equal(await selectedDrive(mobile),'jzx100');
  const gas=await visible(mobile,'[data-input=throttle]');
  const point=await gas.clickablePoint();
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:2}]});
  await mobile.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>=7,{timeout:25000,polling:150});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await record(mobile,'mobile-driving-jzx100');
  assert.deepEqual(mobileErrors,[]);
  console.log('mobile: native orbit input, selected drive and accelerator passed');
  await mobile.close();
 }
}finally{await browser.close();}
