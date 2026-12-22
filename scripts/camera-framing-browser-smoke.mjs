/*
 Vite DEV + real WebGL/keyboard/touch; test-only renderer instrumentation.
 QA_DEPS=/tmp/nd-qa-tools node scripts/camera-framing-browser-smoke.mjs http://127.0.0.1:5173/
*/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const rq=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(rq.resolve(n)).href)).default;
const [p,chrom]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=new URL(process.argv[2]??'http://127.0.0.1:5173/');
const fixture=new URL('__qa_camera_framing.html',url);
const browser=await p.launch({executablePath:await chrom.executablePath(),
 args:[...chrom.args,'--enable-unsafe-swiftshader'],protocolTimeout:100000});
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' != '+b);

async function watch(page,errors){
 page.on('pageerror',e=>errors.push(String(e)));
 await page.setRequestInterception(true);
 page.on('request',async r=>{
  const u=new URL(r.url());
  if(u.href===fixture.href)return r.respond({status:200,contentType:'text/html',
   body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}canvas{display:block;width:100vw;height:100dvh}</style><canvas></canvas>'});
  if(u.origin===url.origin&&u.pathname.endsWith('/src/render.js')){
   try{
    const response=await fetch(u),source=await response.text(),marker='cam.lookAt(smoothLook);';
    assert.ok(response.ok&&source.includes(marker));
    return r.respond({status:200,contentType:'text/javascript',body:source.replace(marker,marker+
     'window.qaFraming={view,menu,vehicle:rigID,position:cam.position.toArray(),local:car.worldToLocal(cam.position.clone()).toArray(),aim:smoothLook.toArray(),fov:cam.fov,radius:Math.hypot(cam.position.x-rover.x,cam.position.z-rover.z)};')});
   }catch(e){errors.push(String(e));return r.abort();}
  }
  return r.continue();
 });
}

async function ui(profile,width,height,touch){
 const page=await browser.newPage(),errors=[];
 await page.setViewport({width,height,hasTouch:touch,isMobile:touch,isLandscape:width>height,deviceScaleFactor:1});
 await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
 try{
  await watch(page,errors);
  await page.evaluateOnNewDocument(()=>{
   const key='north-drive.preferences.v1';
   if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify({quality:'low',reducedMotion:true}));
   localStorage.removeItem('north-drive.camera');
  });
  const click=async selector=>{
   await page.waitForSelector(selector,{visible:true,timeout:25000});
   return touch?page.tap(selector):page.click(selector);
  };
  const measure=async(view,expected,key)=>page.waitForFunction(
   (view,expected,key)=>window.qaFraming?.view===view&&!window.qaFraming.menu&&
     document.querySelector('#drive').dataset.state==='driving'&&
     (expected===null||Math.abs(window.qaFraming[key]-expected)<.0001),
   {timeout:30000,polling:150},view,expected,key).then(()=>page.evaluate(()=>window.qaFraming));
  const selectCameraTab=async button=>{
   await click(button);
   if(touch)await click('#tab-camera');
   else {await page.focus('#tab-graphics');await page.keyboard.press('End');}
   assert.equal(await page.$eval('#tab-camera',e=>e.getAttribute('aria-selected')),'true');
   if(touch)assert.ok(await page.$$eval('.settings-tabs button',buttons=>buttons.every(e=>{
    const r=e.getBoundingClientRect(),label=document.createRange();label.selectNodeContents(e);
    const text=label.getBoundingClientRect();
    return r.height>=44&&r.width>=44&&text.left>=r.left+2&&text.right<=r.right-2;
   })),'all touch tabs are legible, contained and at least 44px');
  };
  const range=async(selector,max)=>{
   if(!touch){await page.focus(selector);await page.keyboard.press(max?'End':'Home');}
   else{
    const a=await page.$eval(selector,(e,max)=>{
     e.scrollIntoView({block:'nearest'});
     const r=e.getBoundingClientRect(),x=max?r.right-4:r.left+4,y=r.top+r.height/2;
     if(r.height<44||document.elementFromPoint(x,y)!==e)throw new Error('inaccessible range endpoint');
     return {x,y};
    },max);
    await page.touchscreen.tap(a.x,a.y);
   }
  };
  const values=()=>page.$$eval('#panel-camera input',es=>es.map(e=>Number(e.value)));
  const out=()=>page.$$eval('#panel-camera output',es=>es.map(e=>e.value));
  const snap=async label=>{if(process.env.QA_SCREENSHOTS)await page.screenshot({path:resolve(process.env.QA_SCREENSHOTS,profile+'-'+label+'.png')});};
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await click('#start');
  const standard=await measure('chase',Math.hypot(6.85,.39),'radius');
  await click('#camera');const stockCabin=await measure('cockpit',width<height?77:63,'fov');await snap('cockpit-stock');
  await click('#camera');const hood=await measure('hood',null,'fov');
  await click('#camera');await measure('chase',standard.radius,'radius');
  await click('#pause');
  await selectCameraTab('#pause-settings');
  assert.deepEqual(await values(),[100,100]);
  await range('#setting-cockpit-fov',false);
  await range('#setting-chase-distance',true);
  assert.deepEqual(await values(),[85,135]);
  assert.deepEqual(await out(),['85%','135%']);await snap('settings-camera');
  await click('#settings-close');await click('#resume');
  const far=await measure('chase',Math.hypot(6.85*1.35,.39),'radius');await snap('chase-far');
  await click('#camera');const narrow=await measure('cockpit',stockCabin.fov*.85,'fov');await snap('cockpit-narrow');
  await click('#camera');const sameHood=await measure('hood',hood.fov,'fov');
  sameHood.local.forEach((value,i)=>close(value,hood.local[i]));
  await page.reload({waitUntil:'domcontentloaded'});
  await selectCameraTab('#menu-settings');assert.deepEqual(await values(),[85,135]);
  await click('#settings-close');await click('#start');
  await measure('chase',far.radius,'radius');
  await click('#camera');await measure('cockpit',narrow.fov,'fov');
  await click('#pause');await selectCameraTab('#pause-settings');
  await click('#settings-reset');assert.deepEqual(await values(),[100,100]);
  await click('#settings-close');await click('#resume');
  await measure('cockpit',stockCabin.fov,'fov');
  const webgl=await page.$eval('#scene',canvas=>Boolean(canvas.getContext('webgl2')));
  assert.ok(webgl);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({profile,chase:[standard.radius,far.radius],cockpit:[stockCabin.fov,narrow.fov],hood:hood.fov,restored:true,reset:true}));
 }finally{await page.close();}
}

try{
 await ui('desktop',980,590,false);
 await ui('phone-landscape',667,375,true);
 await ui('phone-portrait',320,568,true);
 const page=await browser.newPage(),errors=[];
 await watch(page,errors);
 await page.setViewport({width:667,height:375,hasTouch:true,isMobile:true,isLandscape:true,deviceScaleFactor:1});
 await page.goto(fixture.href,{waitUntil:'domcontentloaded'});
 const all=await page.evaluate(async()=>{
  const [{createView},{createCar}]=await Promise.all([import('./src/render.js'),import('./src/physics.js')]);
  const view=createView(document.querySelector('canvas'),{quality:'low',reducedMotion:true}),results=[];
  for(const id of ['e34','priora','f90','jzx100','w212']){
   view.setVehicle(id,0x8996a0);
   const car=createCar(id);Object.assign(car,{s:184,v:30,speed:108,roll:.02,steer:.25});
   const frame=value=>{
    view.setSettings({quality:'low',reducedMotion:true,cockpitFov:value});
    view.frame(car,'cockpit',1,0);return {cam:window.qaFraming,draws:view.getDiagnostics().drawCalls};
   };
   results.push({id,stock:frame(100),narrow:frame(85)});
  }
  return results;
 });
 for(const {id,stock,narrow} of all){
  assert.equal(stock.cam.vehicle,id);assert.equal(narrow.cam.vehicle,id);
  assert.ok(stock.draws>20&&narrow.draws>20);
  close(narrow.cam.fov,stock.cam.fov*.85);
  assert.deepEqual(narrow.cam.position,stock.cam.position);
  assert.deepEqual(narrow.cam.aim,stock.cam.aim);
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({allCabins:all.map(({id,stock,narrow})=>[id,stock.cam.fov,narrow.cam.fov])}));
}finally{await browser.close();}
