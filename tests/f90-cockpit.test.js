import test from 'node:test';
import assert from 'node:assert/strict';
import {LinearMipmapLinearFilter,Raycaster,Vector3} from 'three';
import {CABINS,makeCabin} from '../src/cabins.js';
import {F90_CLOCKS,f90ClusterOrigin,f90NeedleAngle,paintF90Clocks} from '../src/f90-cockpit.js';

function inCanvas(run){
 const prev=globalThis.document;
 const ctx=new Proxy({}, {get(_target,key){
   if(key==='createImageData') return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
   if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
   return ()=>{};
 }});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{return run();}finally{delete globalThis.document;if(prev!==undefined)globalThis.document=prev;}
}

test('original F90 digital cockpit shows actual speed, rpm and gear without replacing red needles or scale',()=>{
 assert.deepEqual([F90_CLOCKS.speedMax,F90_CLOCKS.rpmMax],[330,8000]);
 assert.equal(f90NeedleAngle(-11,330),f90NeedleAngle(0,330));
 assert.equal(f90NeedleAngle(413,330),f90NeedleAngle(330,330));
 function paint(speed,rpm,gear){
   let path=[];const tips=[],values=[];
   const ctx={beginPath:()=>{path=[];},moveTo:(x,y)=>path.push([x,y]),lineTo:(x,y)=>path.push([x,y]),closePath(){},
     fillRect(){},fillText(s){values.push(String(s));},arc(){},stroke(){},fill(){if(path.length===3&&this.fillStyle==='#f36a58')tips.push(path[0]);}};
   paintF90Clocks(ctx,{speed,rpm,gear,redline:7200});return {tips,values};
 }
 const park=paint(0,770,1),drive=paint(114,5300,5),reverse=paint(13,2700,-1);
 assert.equal(drive.tips.length,2);assert.ok(drive.tips[0][0]<drive.tips[1][0]);
 assert.ok(drive.values.includes('330')&&drive.values.includes('8'));
 assert.deepEqual(drive.values.slice(-5),['114','km/h','5.3','×1000','5']);
 assert.equal(reverse.values.at(-1),'R');
 for(let j=0;j<2;j++) assert.ok(Math.hypot(drive.tips[j][0]-park.tips[j][0],drive.tips[j][1]-park.tips[j][1])>60);
 inCanvas(()=>{
   const {cabin,readings,updateInstruments}=makeCabin('f90');
   const texture=cabin.getObjectByName('f90-live-digital-binnacle').material.map;
   assert.equal(texture.minFilter,LinearMipmapLinearFilter);assert.ok(texture.generateMipmaps);
   updateInstruments({speed:53.135,rpm:4311,gear:3});const version=texture.version;
   assert.deepEqual(readings,{speed:53.135,rpm:4311,gear:3});
   updateInstruments({speed:53.120,rpm:4312,gear:3});
   assert.deepEqual(readings,{speed:53.120,rpm:4312,gear:3});
   assert.equal(texture.version,version);
   updateInstruments({speed:53.120,rpm:4312,gear:4});assert.ok(texture.version>version);
 });
});

test('F90 raised eye, wheel and control placements stay as shipped; tangible screen, vents and cowl are closed',()=>inCanvas(()=>{
 const cfg=CABINS.f90,{cabin,rotor,driver}=makeCabin('f90');
 assert.deepEqual([cfg.side,cfg.driverX,cfg.eyeY,cfg.eyeZ,cfg.view,cfg.dashY,cfg.dashZ,cfg.width],
   ['left',-.379,1.346,.346,65,.935,-.848,.902]);
 assert.deepEqual(rotor.parent.position.toArray(),[cfg.driverX,cfg.dashY+.118,cfg.dashZ+.434]);
 assert.deepEqual(driver.selector.position.toArray(),[0,cfg.dashY-.268,cfg.dashZ+.510]);
 assert.deepEqual(driver.brake.position.toArray(),[-.032,cfg.dashY-.245,cfg.dashZ+.587]);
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
 const face=cabin.getObjectByName('f90-live-digital-binnacle'),[x,y,z]=f90ClusterOrigin(cfg);
 for(const bob of [-.021,0,.021]){
   const eye=new Vector3(cfg.driverX,cfg.eyeY+bob,cfg.eyeZ);
   const ray=p=>new Raycaster(eye,new Vector3(...p).sub(eye).normalize(),.045,5.6).intersectObject(cabin,true);
   for(const w of [-.29,-.16,0,.16,.29])assert.equal(ray([w,1.329,-1.47]).length,0,'Dash blocks the road');
   for(const [a,b,c] of [[-.040,.058,.182],[.181,.058,.182],[.070,.195,.02],[.046,-.157,.205],[.721,.012,.16]]){
     assert.ok(ray([a,cfg.dashY+b,cfg.dashZ+c]).length,'Direct view through deep fascia recess');
   }
   for(const [a,b] of [[-.115,-.057],[.057,.115]]){
     let visible=0;
     for(const dy of [-.038,-.023,-.008,.007,.022,.037,.052])for(let i=0;i<5;i++){
       const dx=a+(b-a)*i/4;
       if(ray([x+dx,y+dy,z-.007-dy*.092])[0]?.object===face)visible++;
     }
     assert.ok(visible>=10,`Only ${visible} primary dial samples visible at eye offset ${bob}`);
   }
 }
}));
