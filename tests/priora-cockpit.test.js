import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {CABINS,makeCabin} from '../src/cabins.js';
import {PRIORA_CLOCKS,paintPrioraClocks,prioraClusterOrigin,prioraNeedleAngle} from '../src/priora-cockpit.js';

function inCanvas(run){
 const oldDocument=globalThis.document;
 const ctx=new Proxy({}, {get(_target,key){
   if(key==='createImageData') return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
   if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
   return ()=>{};
 }});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{return run();}finally{delete globalThis.document;if(oldDocument!==undefined)globalThis.document=oldDocument;}
}
test('Priora 2170 has live left tachometer, center speedometer and the existing gear readout',()=>{
 assert.equal(prioraNeedleAngle(-11,200),prioraNeedleAngle(0,200));
 assert.equal(prioraNeedleAngle(222,200),prioraNeedleAngle(200,200));
 assert.ok(prioraNeedleAngle(45,200)>prioraNeedleAngle(0,200));
 function needles(state){
   const tips=[];let path=[];
   const ctx={beginPath:()=>{path=[];},moveTo:(x,y)=>path.push([x,y]),lineTo:(x,y)=>path.push([x,y]),closePath(){},
     fillRect(){},fillText(){},arc(){},stroke(){},fill(){if(this.fillStyle==='#ff7853')tips.push(path[0]);}};
   paintPrioraClocks(ctx,{...state,redline:6600});return tips;
 }
 const idle=needles({speed:0,rpm:810,gear:1}),drive=needles({speed:78,rpm:4410,gear:3});
 assert.equal(idle.length,2);assert.equal(drive.length,2);
 assert.ok(idle[0][0]<idle[1][0]);
 for(let i=0;i<2;i++)assert.ok(Math.hypot(drive[i][0]-idle[i][0],drive[i][1]-idle[i][1])>25);
 inCanvas(()=>{
   const {updateInstruments,readings}=makeCabin('priora');
   updateInstruments({speed:78.5,rpm:4410,gear:3});assert.deepEqual(readings,{speed:78.5,rpm:4410,gear:3});
   updateInstruments({speed:4,rpm:1390,gear:-1});assert.deepEqual(readings,{speed:4,rpm:1390,gear:-1});
 });
});
test('Priora vented center stack and molded cluster are closed where needed, clear at all original glass edges',()=>inCanvas(()=>{
 const cfg=CABINS.priora;
 const {cabin}=makeCabin('priora');
 assert.deepEqual([cfg.driverX,cfg.eyeY,cfg.eyeZ,cfg.view,cfg.dashY,cfg.dashZ,cfg.width],
   [-.343,1.342,.291,64,.923,-.755,.809]);
 const [x,y,z]=prioraClusterOrigin(cfg),face=cabin.getObjectByName('priora-live-analog-face');
 assert.ok(face);
 assert.equal(face.material.map.image.width,PRIORA_CLOCKS.width);
 assert.equal(face.material.map.image.height,PRIORA_CLOCKS.height);
 cabin.updateMatrixWorld(true);
 const stations=[-.99,-.75,-.53,-.28,0,.28,.53,.75,.99],edge=s=>cfg.dashZ-.35+Math.abs(s)**1.92*.077;
 for(let i=1;i<stations.length;i++)for(let j=1;j<8;j++){
   const a=stations[i-1],b=stations[i],t=j/8;
   const xx=cfg.width*(a+(b-a)*t),zz=edge(a)+(edge(b)-edge(a))*t;
   for(const dz of [-.006,-.00015,0,.00015,.006]){
     const ray=new Raycaster(new Vector3(xx,1.6,zz+dz),new Vector3(0,-1,0),0,.87);
     assert.ok(ray.intersectObject(cabin,true).length,'Cowl seam visible through '+[xx,zz+dz]);
   }
 }
 for(const bob of [-.021,0,.021]){
  const eye=new Vector3(cfg.driverX,cfg.eyeY+bob,cfg.eyeZ);
  function ray(target){
    return new Raycaster(eye,new Vector3(...target).sub(eye).normalize(),.045,5.6)
      .intersectObject(cabin,true);
  }
  for(const xx of [-.25,-.16,0,.16,.25]){
    assert.equal(ray([xx,1.30,-1.47]).length,0,'Dashboard obstructs the road through the windscreen');
  }
  for(const [xx,yy,zz] of [[-.040,.043,.157],[.135,.038,.158],[.04,-.118,.230],[.085,-.110,.230]]){
    assert.ok(ray([xx,cfg.dashY+yy,cfg.dashZ+zz]).length,'Direct view through an actual recessed vent or radio bay');
  }
  for(const [a,b] of [[-.135,-.059],[-.025,.060]]){
    let visible=0;
    for(const dy of [-.01,.003,.018,.036,.053]){
     for(let i=0;i<5;i++){
       const dx=a+(b-a)*i/4;
       if(ray([x+dx,y+dy,z-.025-dy*.11])[0]?.object===face)visible++;
     }
    }
    assert.ok(visible>=9,'Insufficient primary dial area visible through the original steering wheel: '+visible);
  }
 }
}));
