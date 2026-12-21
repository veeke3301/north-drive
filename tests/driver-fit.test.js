import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CABINS} from '../src/cabins.js';
import {makeDriverHands} from '../src/driver-hands.js';

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
test('tapered rig holds the cuff to the glove, keeping elbows below the dash',()=>{
 for (const [id,cfg] of Object.entries(CABINS)) {
   const wheel=new T.Group();wheel.position.set(cfg.driverX,cfg.dashY+.118,cfg.dashZ+.434);wheel.rotation.x=-.18;
   const rig=makeDriverHands(cfg,wheel,.173), car={time:0,gear:1,driftBlend:0};
   for(const [angle,mode] of [[0,'wheel'],[1.52,'wheel'],[-1.52,'wheel'],[.80,'gear'],[.65,'brake'],[0,'wheel']]){
     if(mode==='gear')car.gear=2;
     car.driftBlend=mode==='brake'?1:0;
     for(let i=0;i<10;i++){car.time+=.02;rig.update(car,angle,.02,true);}
     let triangles=0,meshes=0;
     for(const arm of rig.root.children){
       const sh=arm.getObjectByName('driver-sleeve'),hand=arm.getObjectByName('driver-glove');
       const pos=sh.geometry.getAttribute('position'),normals=sh.geometry.getAttribute('normal');
       const end=v();
       for(let i=100;i<110;i++)end.add(v().fromBufferAttribute(pos,i));
       end.multiplyScalar(.1);
       const wrist=v(0,-.042,0).applyQuaternion(hand.quaternion).add(hand.position);
       assert.ok(wrist.distanceTo(end)<.00001,id+': visible wrist gap');
       for(let i=0;i<normals.count;i++)assert.ok(Math.abs(v().fromBufferAttribute(normals,i).length()-1)<1e-5,id+': invalid sleeve normal');
       for(let i=30;i<50;i++)assert.ok(v().fromBufferAttribute(pos,i).y<cfg.dashY-.040,id+': elbow blocks the dash');
     }
     rig.root.traverse(n=>{if(n.isMesh){meshes++;triangles+=n.geometry.index.count/3;assert.ok(n.geometry.attributes.position.array.every(Number.isFinite));}});
     assert.equal(meshes,6);assert.ok(triangles<=2100,'mobile hand geometry budget');
     if(mode==='gear')assert.equal(rig.read.selectorReach,1);
     if(mode==='brake')assert.equal(rig.read.brakeReach,1);
   }
 }
});
