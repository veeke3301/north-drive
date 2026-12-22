import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CABINS} from '../src/cabins.js';
import {makeDriverHands} from '../src/driver-hands.js';

const v=()=>new T.Vector3(),z=new T.Vector3(0,0,1),y=new T.Vector3(0,1,0);
const turnLimit=1.52;
function setup(cfg){
 const wheel=new T.Group();
 wheel.position.set(cfg.driverX,cfg.dashY+.118,cfg.dashZ+.434);wheel.rotation.x=-.18;
 const radius=cfg.wheel==='e34-sport'?.173:cfg.wheel==='wide-three'?.169:cfg.wheel==='cut-three'?.171:.168;
 const rig=makeDriverHands(cfg,wheel,radius),car={time:0,gear:1,driftBlend:0};
 return {wheel,radius,rig,car};
}
function at(rig,car,angle,frames=1){
 for(let i=0;i<frames;i++){car.time+=.02;rig.update(car,angle,.02,true);}
 rig.root.updateMatrixWorld(true);rig.selector.updateMatrixWorld(true);rig.brake.updateMatrixWorld(true);
}
function ringCenters(sleeve){
 const data=sleeve.geometry.getAttribute('position');
 return Array.from({length:11},(_,i)=>{
   const c=v();for(let j=0;j<10;j++)c.add(v().fromBufferAttribute(data,10*i+j));return c.multiplyScalar(.1);
 });
}

test('glove tips curl against the back of the actual rim on all five wheels',()=>{
 for(const [id,cfg] of Object.entries(CABINS)){
   const {wheel,radius,rig,car}=setup(cfg),ell=cfg.wheel==='e34-sport'?.965:1;
   const tube=cfg.wheel==='silver-three'||cfg.wheel==='cut-three'?.017:.018;
   for(const angle of Array.from({length:31},(_,i)=>(i-15)*turnLimit/15)){
     at(rig,car,angle);
     for(const arm of rig.root.children){
       const hand=arm.getObjectByName('driver-glove'),pos=hand.children[0].geometry.getAttribute('position');
       for(let finger=0;finger<4;finger++){
         let gap=Infinity,deepest=0;
         // Merged order: 86 palm vertices, then 58 per finger. Sample tips.
         for(let j=40;j<58;j++){
           const p=v().fromBufferAttribute(pos,86+finger*58+j);
           wheel.worldToLocal(hand.localToWorld(p));p.applyAxisAngle(z,-angle);
           const a=Math.atan2(p.y/ell,p.x);
           const d=Math.hypot(p.x-radius*Math.cos(a),p.y-radius*ell*Math.sin(a),p.z-.003*Math.sin(a*2))-tube;
           gap=Math.min(gap,Math.abs(d));deepest=Math.min(deepest,d);
         }
         assert.ok(gap<.0022&&deepest>-.008,id+': fingertips contact without tunnelling');
       }
     }
   }
 }
});

function touches(hand,meshes){
 const pos=hand.children[0].geometry.getAttribute('position');
 return meshes.some(mesh=>{
   mesh.geometry.computeBoundingBox();const b=mesh.geometry.boundingBox;
   for(let i=0;i<pos.count;i++)if(b.distanceToPoint(mesh.worldToLocal(hand.localToWorld(v().fromBufferAttribute(pos,i))))<.002)return true;
   return false;
 });
}
test('cuff stays seated and smooth through steering, selector and handbrake reach',()=>{
 for(const [id,cfg] of Object.entries(CABINS)){
   const {rig,car}=setup(cfg),glove=i=>rig.root.children[i].getObjectByName('driver-glove');
   const shifter=cfg.driverX>0?0:1,parking=cfg.driverX>0||cfg.console==='inset'?0:1;
   for(const angle of [-turnLimit,0,turnLimit]){
     const check=()=>{
       for(let i=0;i<2;i++){
         const hand=glove(i),points=ringCenters(rig.root.children[i].getObjectByName('driver-sleeve'));
         const cuff=points.at(-1),wrist=v().set(0,-.042,0).applyQuaternion(hand.quaternion).add(hand.position);
         assert.ok(cuff.distanceTo(wrist)<1e-5,id+': no cuff gap');
         const dirs=points.slice(1).map((p,j)=>p.clone().sub(points[j]).normalize());
         for(let j=5;j<dirs.length;j++)assert.ok(dirs[j].angleTo(dirs[j-1])<1.38,id+': no abrupt last bend');
         assert.ok(dirs.at(-1).angleTo(y.clone().applyQuaternion(hand.quaternion))<.19,id+': cuff tangent aligns with glove');
       }
     };
     at(rig,car,angle,2);check();
     car.gear=2;
     for(let i=0;i<10;i++){at(rig,car,angle);check();}
     assert.ok(rig.read.selectorReach>.99);
     assert.ok(touches(glove(shifter),rig.selector.children.at(-1).children.slice(1)),id+': selector contact');
     car.driftBlend=1;
     for(let i=0;i<12;i++){at(rig,car,angle);check();}
     assert.ok(rig.read.brakeReach>.99);
     assert.ok(touches(glove(parking),rig.brake.children.at(-1).children),id+': parking lever/switch contact');
     car.driftBlend=0;car.gear=1;
     for(let i=0;i<28;i++){at(rig,car,angle);check();}
     assert.equal(rig.read.mode,'wheel');
   }
 }
});
