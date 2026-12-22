import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeDriverAction,makeDriverHands} from '../src/driver-hands.js';
const frame=(update,car,n=1,active=true)=>{
 let m;
 for(let i=0;i<n;i++)m=update({...car,time:(car.time=(car.time??0)+.02)},.02,active);
 return m;
};
test('real gear transitions reach the selector, hold and return to wheel',()=>{
 const update=makeDriverAction(),car={gear:1};
 assert.equal(frame(update,car,12).mode,'wheel');
 car.gear=2;
 assert.ok(frame(update,car,10).gear>.99);
 assert.equal(frame(update,car,6).mode,'gear');
 assert.equal(frame(update,car,20).mode,'wheel');
});
test('handbrake has priority, reaches and holds then releases; no stale shift on view or reset',()=>{
 const update=makeDriverAction(),car={gear:1};
 frame(update,car);
 car.gear=2;frame(update,car,4);
 car.driftBlend=.9;assert.deepEqual(frame(update,car,12),{mode:'brake',gear:0,brake:1});
 car.gear=3;assert.equal(frame(update,car,20).mode,'brake');
 car.driftBlend=0;
 assert.ok(frame(update,car,3).brake>.20);
 assert.equal(frame(update,car,20).mode,'wheel');
 frame(update,car,3,false);car.gear=1;assert.equal(frame(update,car,3).mode,'wheel');
 car.gear=2;frame(update,car,8);car.time=0;car.gear=1;
 assert.equal(frame(update,car,2).mode,'wheel');
});
test('left and right grips follow physical rim; selector hand mirrored by steering position',()=>{
 const gears=[['classic',-.36,1],['cassette',.35,0]];
 for(const [console,driverX,reachSide] of gears){
   const cfg={console,driverX,dashY:.931,dashZ:-.815,eyeY:1.324,eyeZ:.302};
   const wheel=new T.Group();wheel.position.set(driverX,1.049,-.381);wheel.rotation.x=-.18;
   const rig=makeDriverHands(cfg,wheel,.173),car={gear:1,time:0,driftBlend:0};
   const steer=-.9;
   const advance=(n)=>{
     for(let i=0;i<n;i++){car.time+=.02;rig.update(car,steer,.02,true);}
   };
   advance(3);const hands=rig.read.grip.map(p=>p.slice());
   const back=wheel.quaternion.clone().invert();
   for(const [i,p] of hands.entries()){
     const x=new T.Vector3(...p).sub(wheel.position).applyQuaternion(back);
     assert.ok(Math.abs(Math.hypot(x.x,x.y)-.189)<.001);
     // Compare against the actual cambered local section of the rotated
     // wheel, not a flat disk: the guiding hand can feed the rim.
     const sample=Math.atan2(x.y,x.x)-steer,rest=i===0?Math.PI*.955:Math.PI*.045;
     const z=.032+.003*(Math.sin(sample*2)-Math.sin(rest*2));
     assert.ok(Math.abs(x.z-z)<.001);
   }
   car.gear=2;advance(12);
   assert.ok(rig.read.selectorReach>.97 && rig.read.selector<-.10);
   assert.deepEqual(rig.read.grip[1-reachSide],hands[1-reachSide]);
   assert.ok(new T.Vector3(...rig.read.grip[reachSide]).distanceTo(new T.Vector3(...hands[reachSide]))>.12);
   car.driftBlend=1;advance(12);
   assert.ok(rig.read.control>.24 && rig.read.brakeReach>.95);
   assert.deepEqual(rig.read.grip[1-reachSide],hands[1-reachSide]);
   car.driftBlend=0;advance(16);assert.deepEqual(rig.read.grip,hands);
 }
});
