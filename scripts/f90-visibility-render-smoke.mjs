/*
 Real WebGL2 only. The QA route intercept exposes actual camera/cabin objects
 without changing the engine. QA_DEPS points to puppeteer-core + @sparticuz/chromium.
 QA_DEPS=/tmp/nd-qa-tools node scripts/f90-visibility-render-smoke.mjs http://127.0.0.1:5173/
*/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const qa=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(qa.resolve(n)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const origin=new URL(process.argv[2]??'http://127.0.0.1:5173/');
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const dimensions=[['desktop',1100,640,false],['landscape',740,390,true],['portrait',390,740,true]];
try{
 for(const [profile,w,h,mobile] of dimensions.filter(x=>!process.env.PROFILE||x[0]===process.env.PROFILE)){
  const page=await browser.newPage(),error=[];
  page.on('pageerror',e=>error.push(String(e)));
  await page.setViewport({width:w,height:h,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:w>h});
  await page.setRequestInterception(true);
  const fixture=new URL('__ndqa_f90_eye.html',origin).href;
  page.on('request',async request=>{
   const u=new URL(request.url());
   if(u.href===fixture)return request.respond({status:200,contentType:'text/html',body:
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}canvas{width:100vw;height:100dvh}</style><canvas></canvas>'});
   if(u.origin===origin.origin&&u.pathname.endsWith('/src/render.js')){
    try{
     const response=await fetch(u),module=await response.text(),marker='return {frame,getDiagnostics';
     assert.ok(module.includes(marker),'runtime object inspection seam');
     const body=module.replace(marker,'return {examine:()=>({cam,car,cabin:cockpit,cfg:cabinRig.cfg,T}),frame,getDiagnostics');
     return request.respond({status:response.status,contentType:'text/javascript',body});
    }catch(e){error.push(String(e));return request.abort();}
   }
   return request.continue();
  });
  await page.goto(fixture,{waitUntil:'domcontentloaded'});
  const data=await page.evaluate(async ()=>{
   const [{createView},{createCar},{sampleRoad,worldPoint}]=await Promise.all([import('./src/render.js'),import('./src/physics.js'),import('./src/road.js')]);
   const canvas=document.querySelector('canvas'),view=createView(canvas,{quality:'low',season:'winter',reducedMotion:true});
   const gl=canvas.getContext('webgl2');if(!gl)throw Error('WebGL2 required');
   view.setVehicle('f90',0x8996a0);
   const {cam,car,cabin,cfg,T}=view.examine(),state=createCar('f90');
   const ray=new T.Raycaster(),direction=new T.Vector3(),meshes=[];
   cabin.traverseVisible(mesh=>{if(mesh.isMesh&&mesh.material.visible!==false&&(!mesh.material.transparent||mesh.material.opacity>=.88))meshes.push(mesh);});
   const frame=()=>view.frame(state,'cockpit',4,1/60,false);
   const clear=(target)=>{
    const point=target.clone().project(cam);
    if(Math.abs(point.x)>=1||Math.abs(point.y)>=1||Math.abs(point.z)>=1)return false;
    direction.subVectors(target,cam.position);
    ray.far=direction.length()-.008;
    ray.set(cam.position,direction.normalize());
    return ray.intersectObjects(meshes,false).length===0;
   };
   const rows=[],motion=[];
   state.speed=52;state.v=52/3.6;state.rpm=2650;state.gear=3;
   for(const s of [0,194]){
    state.s=s;view.frame(state,'chase',4,1/60,false);frame();frame();
    const [ox,oz]=view.getDiagnostics().origin;
    const distances=[6,8,10,12,16,20,24,32,40,52];
    const visible=(d,across)=>{
     const h=sampleRoad(s+d);
     const [x,y,z]=worldPoint(s+d,state.offset+across,.035,h);
     return clear(new T.Vector3(x-ox,y,z-oz));
    };
    rows.push({s,near:distances.find(d=>visible(d,0))??null,nearSamples:distances.filter(d=>d>=8&&d<=24)
     .flatMap(d=>[-.65,0,.65].map(x=>visible(d,x))).filter(Boolean).length});
   }
   for(const gear of [-1,0,1,2,3,4,5,6,7,8]){
    state.gear=gear;state.roll=gear%2?.085:-.085;
    state.steer=gear%2?.35:-.35;frame();
    const local=car.worldToLocal(cam.position.clone());
    const sides=[];
    for(const angle of [-16,16]){
     const a=angle*Math.PI/180;
     const target=new T.Vector3(Math.sin(a),0,-Math.cos(a)).multiplyScalar(36).applyQuaternion(car.quaternion).add(cam.position);
     sides.push(clear(target));
    }
    motion.push({gear,local:local.toArray(),sides});
   }
   return {rows,motion,eye:[cfg.driverX,cfg.eyeY,cfg.eyeZ],roofMargin:cfg.roofY-cfg.eyeY,fov:cam.fov,draws:view.getDiagnostics().drawCalls,error:gl.getError()};
  });
  assert.equal(data.error,0);assert.deepEqual(error,[]);
  assert.equal(data.fov,w>h?65:79);
  assert.ok(data.draws>25&&data.roofMargin>=.15);
  assert.deepEqual(data.eye,[-.379,1.346,.346]);
  assert.ok(data.rows[0].near<=12&&data.rows[0].nearSamples>=12,JSON.stringify(data.rows[0]));
  assert.ok(data.rows[1].near<=16&&data.rows[1].nearSamples>=9,JSON.stringify(data.rows[1]));
  for(const sample of data.motion){
   assert.ok(sample.local.every((v,i)=>Math.abs(v-data.eye[i])<1e-8),`camera shifted in gear ${sample.gear}`);
   assert.deepEqual(sample.sides,[true,true],`window obstructed in gear ${sample.gear}`);
  }
  console.log(JSON.stringify({profile,...data}));
  await page.close();
 }
}finally{await browser.close();}
