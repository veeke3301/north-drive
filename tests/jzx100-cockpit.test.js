import test from 'node:test';
import assert from 'node:assert/strict';
import {LinearMipmapLinearFilter,Raycaster,Vector3} from 'three';
import {CABINS,makeCabin} from '../src/cabins.js';
import {JZX_CLOCKS,jzxClusterOrigin,jzxNeedleAngle,paintJzxClocks} from '../src/jzx100-cockpit.js';

function inCanvas(run){
 const prev=globalThis.document;
 const ctx=new Proxy({}, {get(_target,key){
   if(key==='createImageData') return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
   return ()=>{};
 }});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{return run();}finally{delete globalThis.document;if(prev!==undefined)globalThis.document=prev;}
}

test('Mark II Tourer panel has live 180 km/h and 8000 RPM analog dials and loaded-mip filtering',()=>{
 assert.equal(jzxNeedleAngle(-11,180),jzxNeedleAngle(0,180));
 assert.equal(jzxNeedleAngle(204,180),jzxNeedleAngle(180,180));
 assert.ok(jzxNeedleAngle(90,180)>jzxNeedleAngle(45,180));
 assert.deepEqual([JZX_CLOCKS.speedMax,JZX_CLOCKS.rpmMax],[180,8000]);
 function needles({speed,rpm,gear}){
   const tips=[],text=[];let path=[];
   const ctx={beginPath:()=>{path=[];},moveTo:(x,y)=>path.push([x,y]),lineTo:(x,y)=>path.push([x,y]),closePath(){},
     fillRect(){},fillText(s){text.push(String(s));},arc(){},stroke(){},fill(){if(path.length===3&&this.fillStyle==='#ed9b53')tips.push(path[0]);}};
   paintJzxClocks(ctx,{speed,rpm,gear,redline:7300});return {tips,text};
 }
 const idle=needles({speed:0,rpm:800,gear:1}),drive=needles({speed:91,rpm:4800,gear:3});
 assert.equal(idle.tips.length,2);assert.equal(drive.tips.length,2);
 assert.ok(idle.tips[0][0]<idle.tips[1][0]);
 for(let i=0;i<2;i++)assert.ok(Math.hypot(drive.tips[i][0]-idle.tips[i][0],drive.tips[i][1]-idle.tips[i][1])>60);
 assert.ok(drive.text.includes('180')&&drive.text.includes('8')&&drive.text.at(-1)==='3');
 assert.equal(needles({speed:4,rpm:1200,gear:-1}).text.at(-1),'R');
 inCanvas(()=>{
   const {cabin,readings,updateInstruments}=makeCabin('jzx100');
   const texture=cabin.getObjectByName('jzx100-live-analog-face').material.map;
   assert.equal(texture.minFilter,LinearMipmapLinearFilter);assert.ok(texture.generateMipmaps);
   updateInstruments({speed:53.135,rpm:4311,gear:3});const version=texture.version;
   assert.deepEqual(readings,{speed:53.135,rpm:4311,gear:3});
   updateInstruments({speed:53.120,rpm:4312,gear:3});
   assert.deepEqual(readings,{speed:53.120,rpm:4312,gear:3});
   assert.equal(texture.version,version,'Subvisual stationary variation need not upload a frame');
   updateInstruments({speed:53.120,rpm:4312,gear:4});
   assert.ok(texture.version>version,'Gear changes always update the panel');
 });
});

test('JZX100 surrounds cover the original cowl and recesses, with a clear RHD view above them',()=>inCanvas(()=>{
 const cfg=CABINS.jzx100,{cabin,driver}=makeCabin('jzx100');
 assert.deepEqual([cfg.side,cfg.driverX,cfg.eyeY,cfg.eyeZ,cfg.view,cfg.dashY,cfg.dashZ,cfg.width],
   ['right',.350,1.315,.313,64,.923,-.772,.834]);
 assert.deepEqual(driver.selector.position.toArray(),[0,cfg.dashY-.268,cfg.dashZ+.510]);
 assert.deepEqual(driver.brake.position.toArray(),[.077,cfg.dashY-.284,cfg.dashZ+.847]);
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
 const face=cabin.getObjectByName('jzx100-live-analog-face'),[x,y,z]=jzxClusterOrigin(cfg);
 // The old straight texture plane projected above the curved visor at the
 // outer corners. Only the center may reach the cap on this cropped face.
 const pos=face.geometry.getAttribute('position');
 for(let j=0;j<pos.count;j++)if(Math.abs(pos.getX(j)-x)>.21)assert.ok(pos.getY(j)<y+.058);
 for(const bob of [-.021,0,.021]){
   const eye=new Vector3(cfg.driverX,cfg.eyeY+bob,cfg.eyeZ);
   const ray=p=>new Raycaster(eye,new Vector3(...p).sub(eye).normalize(),.045,5.6).intersectObject(cabin,true);
   for(const w of [-.29,-.16,0,.16,.29])assert.equal(ray([w,1.301,-1.47]).length,0,'Dash blocks the road');
   for(const [a,b,c] of [[-.192,.107,.157],[-.077,.106,.157],[-.07,-.012,.21],[-.69,.035,.16],[.704,.062,.18]]){
     assert.ok(ray([a,cfg.dashY+b,cfg.dashZ+c]).length,'Direct view through deep fascia recess');
   }
   for(const [a,b] of [[-.119,-.060],[.060,.119]]){
     let visible=0;
     for(const dy of [-.022,-.007,.008,.023,.038,.053])for(let i=0;i<5;i++){
       const dx=a+(b-a)*i/4;
       if(ray([x+dx,y+dy,z-.017-dy*.080])[0]?.object===face)visible++;
     }
     assert.ok(visible>=10,`Only ${visible} samples of primary dial visible at eye offset ${bob}`);
   }
 }
}));
