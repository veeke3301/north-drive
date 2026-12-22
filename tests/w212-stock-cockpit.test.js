import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Raycaster,Vector3} from 'three';
import {makeCabin} from '../src/cabins.js';
import {W212_DIALS,w212Angle,w212ClockAngles,paintW212Telemetry} from '../src/w212-cockpit.js';

function inCanvas(fn){
 const prev=globalThis.document;
 globalThis.document={createElement(){
   const cv={},ctx=new Proxy({canvas:cv},{get(t,k){
     if(k in t)return t[k];
     if(k==='createImageData')return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
     if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});
     return ()=>{};
   }});cv.getContext=()=>ctx;return cv;
 }};
 try{return fn();}finally{if(prev===undefined)delete globalThis.document;else globalThis.document=prev;}
}
test('W212 AMG central rim pointer and right tach follow actual speed and RPM; reverse/neutral stay distinct',()=>{
 const labels=[],tips=[];let lastPoint;
 const ctx={beginPath(){},moveTo(){},lineTo:(x,y)=>{lastPoint=[x,y];},stroke:()=>tips.push(lastPoint),fillRect(){},arc(){},fill(){},fillText:s=>labels.push(s)};
 paintW212Telemetry(ctx,{speed:160,rpm:4000,gear:3});
 assert.deepEqual(labels,['160','3']);
 const [,[x,y,r],[rx,ry,rr]]=W212_DIALS.centers;
 assert.ok(Math.abs(tips[0][0]-x)<.001&&Math.abs(tips[0][1]-(y-r+8))<.001);
 assert.ok(Math.abs(tips[1][0]-rx)<.001&&Math.abs(tips[1][1]-(ry-rr+12))<.001);
 for(const [g,s] of [[-1,'R'],[0,'N'],[7,'7']]){paintW212Telemetry(ctx,{speed:0,rpm:780,gear:g});assert.equal(labels.at(-1),s);}
 assert.equal(w212Angle(-2,320),w212Angle(0,320));assert.equal(w212Angle(10000,8000),w212Angle(8000,8000));
});
test('W212 clock uses selectable world time and stock gauges stay independent of the Peter_D choice',()=>inCanvas(()=>{
 const {cabin,selectSharedTrim,readings,updateInstruments}=makeCabin('w212');
 const live=cabin.getObjectByName('w212-live-triple-tubes'),face=live.material.map,clock=cabin.getObjectByName('w212-world-clock');
 assert.ok(live);assert.equal(face.image.width,600);assert.equal(clock.visible,false);
 const state={speed:38.40,rpm:1745,gear:3};updateInstruments(state,195);
 assert.deepEqual(readings,state);assert.ok(clock.visible);
 assert.deepEqual(clock.children.map(n=>n.rotation.z),w212ClockAngles(195).map(a=>-a));
 assert.equal(w212ClockAngles(null),null);
 const version=face.version;updateInstruments({...state,speed:38.41},196);assert.equal(face.version,version);
 updateInstruments({...state,speed:38.51},196);assert.ok(face.version>version,'Rounded digital speed must repaint across 0.5');
 assert.equal(selectSharedTrim(new Group()),true);
 const alt=cabin.getObjectByName('licensed-w212-shared-trim');
 assert.equal(live.parent.parent.visible,false);assert.equal(alt.visible,true);
 const donorState={speed:95,rpm:5100,gear:6};const donorVersion=face.version;
 updateInstruments(donorState,800);assert.deepEqual(readings,donorState);assert.equal(face.version,donorVersion);
 assert.equal(alt.getObjectByName('w212-world-clock'),undefined);assert.equal(alt.getObjectByName(live.name),undefined);
 assert.equal(selectSharedTrim(null),false);assert.equal(alt.visible,false);assert.ok(live.parent.parent.visible);
 assert.ok(face.version>donorVersion);assert.deepEqual(clock.children.map(n=>n.rotation.z),w212ClockAngles(800).map(a=>-a));
 updateInstruments(donorState,null);assert.equal(clock.visible,false);
}));
test('stock W212 keeps fascia closed and all three barrel faces visible from the original driving eye',()=>inCanvas(()=>{
 const {cabin,cfg}=makeCabin('w212');cabin.updateMatrixWorld(true);
 const live=cabin.getObjectByName('w212-live-triple-tubes'),f=.00080;
 for(const bob of [-.018,0,.018]){
   const eye=new Vector3(cfg.driverX,cfg.eyeY+bob,cfg.eyeZ);
   const ray=p=>new Raycaster(eye,new Vector3(...p).sub(eye).normalize(),.045,5.6).intersectObject(cabin,true);
   for(const x of [-.25,0,.25])assert.equal(ray([x,1.36,-1.62]).length,0,'Dash blocks windscreen');
   for(const x of [-.60,-.3,0,.3,.60])assert.ok(ray([x,.90,-1.32]).length,'Light leak behind fascia');
   for(const [cx,cy,r] of W212_DIALS.centers){
     let hits=0;
     for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
       const dx=i*r*.23,dy=j*r*.23;
       const target=[cfg.driverX+(cx-300+dx)*f,cfg.dashY+.215+(104-cy+dy)*f,cfg.dashZ+.183-.008-dy*f*.10];
       if(ray(target)[0]?.object===live)hits++;
     }
     assert.ok(hits>=5,'Only '+hits+' visible samples on gauge at '+cx+' from '+bob);
   }
 }
}));
