import test from 'node:test';
import assert from 'node:assert/strict';
import {LinearMipmapLinearFilter,Raycaster,Vector3} from 'three';
import {CABINS,makeCabin} from '../src/cabins.js';
import {E34_CLOCKS,e34BinnacleCenter,e34NeedleAngle,paintE34Clocks} from '../src/e34-cockpit.js';

function inCanvas(run){
 const oldDocument=globalThis.document;
 const ctx=new Proxy({}, {get(_target,key){
   if(key==='createImageData') return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
   if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
   return ()=>{};
 }});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{return run();}finally{
   delete globalThis.document;
   if(oldDocument!==undefined)globalThis.document=oldDocument;
 }
}
test('E34 gauges respond via two distinct analog needles and retain the actual transmission readout',()=>{
 assert.equal(e34NeedleAngle(-88,300),e34NeedleAngle(0,300));
 assert.equal(e34NeedleAngle(301,300),e34NeedleAngle(300,300));
 assert.ok(e34NeedleAngle(45,300)>e34NeedleAngle(0,300));
 const dialTips=state=>{
   const tips=[];let path=[];
   const ctx={beginPath:()=>{path=[];},moveTo:(x,y)=>path.push([x,y]),lineTo:(x,y)=>path.push([x,y]),closePath(){},
     fillRect(){},fillText(){},arc(){},stroke(){},fill(){if(this.fillStyle==='#ff8055')tips.push(path[0]);}};
   paintE34Clocks(ctx,{...state,redline:7400});return tips;
 };
 const idle=dialTips({speed:0,rpm:850,gear:1});
 assert.equal(idle.length,2);
 const driving=dialTips({speed:87,rpm:4300,gear:3});
 assert.equal(driving.length,2);
 for(let i=0;i<2;i++)assert.ok(Math.hypot(driving[i][0]-idle[i][0],driving[i][1]-idle[i][1])>25);
 inCanvas(()=>{
   const {updateInstruments,readings}=makeCabin('e34');
   updateInstruments({speed:87.25,rpm:4312,gear:3});
   assert.deepEqual(readings,{speed:87.25,rpm:4312,gear:3});
   updateInstruments({speed:5,rpm:1400,gear:-1});
   assert.deepEqual(readings,{speed:5,rpm:1400,gear:-1});
 });
});
test('E34 texture keeps the full marked sweep but labels only larger reference values',()=>{
 const labels=[];
 const record=new Proxy({fillText:(value,x)=>{if(x>100&&x<530)labels.push(String(value));}},{get:(target,key)=>target[key]||(()=>{})});
 paintE34Clocks(record,{speed:85,rpm:4200,gear:3,redline:7400});
 assert.deepEqual(labels.filter(t=>/^\d+$/.test(t)),['0','60','120','180','240','300','0','2','4','6','8']);
 assert.deepEqual([E34_CLOCKS.speedLimit,E34_CLOCKS.rpmLimit],[300,8000]);
 assert.ok(E34_CLOCKS.textureWidth*E34_CLOCKS.textureHeight<E34_CLOCKS.width*E34_CLOCKS.height);
});
test('E34 binnacle keeps the matched windshield seam and a clear road sight line',()=>inCanvas(()=>{
 const cfg=CABINS.e34;
 const {cabin}=makeCabin('e34');
 assert.deepEqual([cfg.driverX,cfg.eyeY,cfg.eyeZ,cfg.view,cfg.dashY,cfg.dashZ,cfg.width],
   [-.363,1.324,.302,63,.931,-.815,.85]);
 const [x,y,z]=e34BinnacleCenter(cfg),face=cabin.getObjectByName('e34-live-analog-face');
 assert.ok(face);
 assert.equal(face.material.map.image.width,E34_CLOCKS.textureWidth);
 assert.equal(face.material.map.image.height,E34_CLOCKS.textureHeight);
 assert.equal(face.material.map.generateMipmaps,true);
 assert.equal(face.material.map.minFilter,LinearMipmapLinearFilter);
 cabin.updateMatrixWorld(true);
 const stations=[-.99,-.75,-.53,-.28,0,.28,.53,.75,.99],edge=s=>cfg.dashZ-.35+Math.abs(s)**1.92*.077;
 for(let i=1;i<stations.length;i++)for(let j=1;j<8;j++){
   const a=stations[i-1],b=stations[i],t=j/8;
   const xx=cfg.width*(a+(b-a)*t),zz=edge(a)+(edge(b)-edge(a))*t;
   for(const dz of [-.005,-.00025,0,.00025,.005]){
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
  for(const sx of [-.25,-.16,0,.16,.25]){
    assert.equal(ray([sx,1.30,-1.47]).length,0,'Binnacle obstructs road through the windscreen');
  }
  for(const side of [-1,1]){
    let visible=0;
    for(const dy of [-.015,0,.018,.036,.053]){
     for(const dx of [.030,.047,.067,.088,.106]){
      const hits=ray([x+side*dx,y+dy,z-.016-dy*.12]);
      if(hits[0]?.object===face)visible++;
     }
    }
    assert.ok(visible>=9,'Insufficient primary dial area visible through the original steering wheel: '+visible);
  }
 }
}));
