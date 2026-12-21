/*
 Real WebGL matched reflection verification. Run with Vite DEV URLs.
 npm install --prefix /tmp/nd-qa-tools puppeteer-core @sparticuz/chromium
 QA_DEPS=/tmp/nd-qa-tools QA_SCREENSHOTS=/tmp/shots \
   node scripts/reflections-render-smoke.mjs http://127.0.0.1:5182/ [baseline-url]
 PROFILE=desktop|mobile|fallback may select a single profile. QA_DIAGNOSTIC=1
 collects results without enforcing that the candidate already has reflections.
*/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';

const requireQA=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const urls=process.argv.slice(2).map(u=>new URL(u));
assert.ok(urls.length===1||urls.length===2,'candidate URL and optional exact baseline DEV URL');
const output=process.env.QA_SCREENSHOTS;
if(output)await mkdir(output,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const profileList=['desktop','mobile','fallback'].filter(p=>!process.env.PROFILE||p===process.env.PROFILE);
const diagnostic=process.env.QA_DIAGNOSTIC==='1';

function signal(a,b){
 assert.equal(a.length,b.length);
 let touched=0,total=0,max=0,large=0;
 for(let i=0;i<a.length;i+=3){
  const n=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
  if(n>=3)touched++;if(n>=18)large++;
  max=Math.max(max,n);total+=n;
 }
 return {changed:touched,large,max,mean:+(total/(a.length/3)).toFixed(2)};
}

async function inspect(origin,profile,label){
 const mobile=profile==='mobile',fallback=profile==='fallback';
 const page=await browser.newPage(),errors=[];
 await page.setViewport({width:mobile?740:1100,height:mobile?390:640,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text());else if(process.env.QA_VERBOSE==='1')console.error(profile,label,e.text());});
 await page.evaluateOnNewDocument(unsupported=>{
  const proto=WebGL2RenderingContext.prototype,lookup=proto.getExtension;
  if(unsupported)proto.getExtension=function(name){return name==='EXT_color_buffer_float'?null:lookup.call(this,name);};
  const counts=window.__ndRefDraws={offscreen:0,main:0}, bound=new WeakMap(),bind=proto.bindFramebuffer;
  proto.bindFramebuffer=function(target,object){
   if(target!==this.READ_FRAMEBUFFER)bound.set(this,!!object);
   return bind.call(this,target,object);
  };
  for(const key of ['drawArrays','drawArraysInstanced','drawElements','drawElementsInstanced']){
   const raw=proto[key];
   proto[key]=function(...args){
    counts[bound.get(this)?'offscreen':'main']++;
    return raw.apply(this,args);
   };
  }
 },fallback);
 try{
  await page.setRequestInterception(true);
  const fixture=new URL('__ndqa_reflections.html',origin).href;
  page.on('request',async request=>{
   const url=new URL(request.url());
   if(url.href===fixture)return request.respond({status:200,contentType:'text/html',body:
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}canvas{width:100vw;height:100dvh;display:block}</style><canvas></canvas>'});
   if(url.origin===origin.origin&&url.pathname.endsWith('/src/render.js')){
    try{
     const r=await fetch(url),raw=await r.text(),marker='return {frame,getDiagnostics';
     assert.ok(raw.includes(marker),'diagnostics seam');
     const needle=`return {qaReflections:(which,off)=>{const s=which==='garage'?showroom.scene:scene;
       if(off===true){
         const materialState=new Map();const oldIntensity=s.environmentIntensity;
         s.environmentIntensity=0;
         car.traverse(o=>{const m=o.material;if(m?.envMap&&!materialState.has(m)){materialState.set(m,m.envMapIntensity);m.envMapIntensity=0;}});
         return ()=>{s.environmentIntensity=oldIntensity;for(const [m,intensity] of materialState)m.envMapIntensity=intensity;};
       }
       const t=rig.paint.envMap??s.environment;const get=m=>m&&{env:m.envMap?.uuid??null,roughness:m.roughness,metalness:m.metalness,clearcoat:m.clearcoat??0};
       return {active:t?.uuid??null,intensity:rig.paint.envMap?rig.paint.envMapIntensity:s.environmentIntensity,textures:gl.info.memory.textures,
         diagnostics:getDiagnostics().reflections??null,programs:gl.info.programs?.length??0,map:[t?.image?.width??0,t?.image?.height??0],car:get(rig.paint),road:get(asphalt)};
       },frame,getDiagnostics`;
     return request.respond({status:r.status,contentType:'text/javascript',body:raw.replace(marker,needle)});
    }catch(error){errors.push(String(error));return request.abort();}
   }
   return request.continue();
  });
  await page.goto(fixture,{waitUntil:'domcontentloaded'});
  const trace=await page.evaluate(async ({mobile,fallback,saveShots})=>{
   const [{createView},{createCar}]=await Promise.all([import('./src/render.js'),import('./src/physics.js')]);
   const canvas=document.querySelector('canvas'),view=createView(canvas,{quality:'high',reducedMotion:true,season:'summer'});
   const gl=canvas.getContext('webgl2');
   if(!gl)throw Error('Actual WebGL2 context required');
   const state=createCar('f90'); state.s=208;state.v=0;state.speed=0;
   const body=0x253442, paint=0x86959b;
   const pixels=(region)=>{
    const raster=[],[x1,y1,x2,y2]=region;
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,rgba=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    for(let i=0;i<38;i++)for(let j=0;j<20;j++){
     const x=x1+(x2-x1)*(i+.5)/38,y=y1+(y2-y1)*(j+.5)/20;
     const o=(Math.floor((1-y)*h)*w+Math.floor(x*w))*4;
     raster.push(rgba[o],rgba[o+1],rgba[o+2]);
    }
    return raster;
   };
   const captures={};
   const snapshot=(which,name,region)=>{
    const r={...view.qaReflections(which),drawCalls:view.getDiagnostics().drawCalls,triangles:view.getDiagnostics().triangles,
      dimensions:[gl.drawingBufferWidth,gl.drawingBufferHeight],pixels:pixels(region)};
    if(saveShots&&name){const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;copy.getContext('2d').drawImage(canvas,0,0);captures[name]=copy.toDataURL('image/png').split(',')[1];}
    return r;
   };
   const orbit={yaw:2.33,pitch:.225,zoom:6.16,lights:false};
   const draw=(m,time=1,set=orbit)=>view.frame(state,'chase',time,1/60,false,m==='garage'?set:null);
   const gd=[.27,.20,.74,.57],rd=[.28,.39,.72,.83],modes={};
   view.setVehicle('f90',body);
   console.log('starting garage');draw('garage');draw('garage');modes.garageDark=snapshot('garage','garage-dark',gd);
   draw('garage',1,{...orbit,yaw:orbit.yaw-.81});modes.garageOrbit=snapshot('garage','garage-orbit',gd);
   view.setVehicle('f90',paint);draw('garage');modes.garageSilver=snapshot('garage','garage-silver',gd);
   // Per-scene reflection-only A/B. The direct/ambient lights and materials remain identical.
   const restoreGarage=view.qaReflections('garage',true);draw('garage');modes.garageOff=snapshot('garage',null,gd);restoreGarage();
   const drive=(n)=>{for(let i=0;i<n;i++)draw('road');};
   console.log('starting summer road');view.setVehicle('f90',body);drive(8);
   modes.road=snapshot('road','summer-road-high',rd);
   const restoreRoad=view.qaReflections('road',true);draw('road');modes.roadOff=snapshot('road',null,rd);restoreRoad();
   draw('road');const between={...window.__ndRefDraws};
   drive(6);
   modes.roadStable=snapshot('road',null,rd);
   const counted={...window.__ndRefDraws};const warmDraws={offscreen:counted.offscreen-between.offscreen,main:counted.main-between.main};
   view.setSettings({quality:'low',reducedMotion:true});drive(4);
   modes.low=snapshot('road','summer-road-low',rd);
   view.setSettings({quality:'invalid-test-quality',reducedMotion:true});drive(4);
   modes.auto=snapshot('road',null,rd);
   view.setSettings({quality:'high',reducedMotion:true});drive(4);
   modes.returnHigh=snapshot('road',null,rd);
   view.setSeason('winter');drive(8);modes.winter=snapshot('road','winter-road-high',rd);
   view.setSeason('summer');drive(8);modes.summerAgain=snapshot('road',null,rd);
   const supportsFloat=!!gl.getExtension('EXT_color_buffer_float');
   return {mobile,fallback,supportsFloat,modes,captures,warmDraws,glError:gl.getError()};
  },{mobile,fallback,saveShots:Boolean(output)});
  assert.equal(trace.glError,0,'WebGL completed without a recorded error');
  assert.equal(trace.supportsFloat,!fallback,'float color-target control');
  assert.deepEqual(errors.filter(s=>!s.includes('404')),[]);
  const m=trace.modes;
  for(const n of Object.keys(m)){
   assert.ok(m[n].drawCalls>21&&m[n].triangles>2400,`${n}: visible 3D geometry`);
   assert.ok(new Set(m[n].pixels).size>30,`${n}: framebuffer is not blank`);
  }
  assert.ok(signal(m.garageDark.pixels,m.garageSilver.pixels).changed>15,'actual paint color changes');
  assert.ok(signal(m.garageDark.pixels,m.garageOrbit.pixels).changed>45,'actual camera orbits');
  assert.ok(m.low.dimensions[0]<m.road.dimensions[0]&&m.auto.dimensions[0]>=m.low.dimensions[0],'quality switch and safe unknown preset');
  assert.ok(m.roadStable.textures<=m.road.textures+1,'no accumulation of environment render targets at rest');
  assert.equal(m.roadStable.active,m.road.active,'stable environment texture across identical route frames');
  assert.ok(m.returnHigh.textures<=m.road.textures+3,'high-low-auto-high does not retain extra quality layers');
  assert.ok(trace.warmDraws.offscreen<=m.roadStable.drawCalls*6*3,'offscreen passes are bounded per frame');
  if(output){
   for(const [name,base64] of Object.entries(trace.captures))await writeFile(resolve(output,`${label}-${profile}-${name}.png`),Buffer.from(base64,'base64'));
  }
  delete trace.captures;
  return trace;
 }finally{await page.close();}
}

try{
 for(const profile of profileList){
  const candidate=await inspect(urls[0],profile,'candidate');
  const baseline=urls[1]?await inspect(urls[1],profile,'baseline'):null;
  const m=candidate.modes,b=baseline?.modes;
  const garage=signal(m.garageSilver.pixels,m.garageOff.pixels),road=signal(m.road.pixels,m.roadOff.pixels);
  const compare=b?{garage:signal(m.garageSilver.pixels,b.garageSilver.pixels),road:signal(m.road.pixels,b.road.pixels)}:null;
  if(!diagnostic){
   if(profile==='fallback'){
    assert.ok(!m.road.active&&!m.winter.active&&!m.garageSilver.active,'no float targets allocated in unsupported profile');
    assert.equal(m.summerAgain.diagnostics?.captures,0,'unsupported hardware does not try to generate probes');
   }
   else{
    assert.ok(m.garageSilver.active&&garage.changed>12,'reflection responds on the actual garage framebuffer');
    assert.ok(m.road.active&&road.changed>8,'reflection responds on the actual road framebuffer');
    assert.ok(!m.low.active,'low has no active road probe');
    assert.ok(m.winter.active&&m.winter.active!==m.road.active,'winter and summer have distinct probes');
    assert.equal(m.summerAgain.active,m.road.active,'returning season reuses its baked radiance');
    assert.equal(m.returnHigh.active,m.road.active,'quality toggling reuses baked radiance');
    assert.equal(m.roadStable.diagnostics?.captures,m.road.diagnostics?.captures,'no extra capture on ordinary frames');
    assert.equal(m.summerAgain.diagnostics?.probes,3,'at most one capture per visible environment');
    assert.ok(m.road.intensity>0&&m.road.intensity<1.6,'restrained environmental reflection brightness');
    if(b)assert.ok(compare.road.changed>8,'real road appearance changed from the baseline without resorting to a fake control');
   }
  }
  if(b){
   assert.ok(m.roadStable.drawCalls<=b.roadStable.drawCalls*1.25+8,'steady driving draw-call budget');
   assert.ok(m.low.drawCalls<=b.low.drawCalls*1.20+6,'low preset draw-call budget');
   assert.ok(candidate.warmDraws.offscreen<=baseline.warmDraws.offscreen+6,'no additional continuous reflection pass');
  }
  const compact=r=>Object.fromEntries(Object.entries(r.modes).map(([k,{pixels,...v}])=>[k,v]));
  const json={profile,garageAB:garage,roadAB:road,compare,warmDraws:candidate.warmDraws,candidate:compact(candidate),baseline:baseline&&compact(baseline)};
  console.log(JSON.stringify(json));
  if(output)await writeFile(resolve(output,`reflections-${profile}.json`),JSON.stringify(json,null,2)+'\n');
 }
}finally{await browser.close();}
