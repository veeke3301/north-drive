import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {makeGarageModel} from '../src/garage-models.js';
import {applyTurnSignals,readTurnSignals} from '../src/turn-signals.js';

test('E34 rear has a separate low lid lamp, a painted upper lid and independent amber corner visible from behind and from the side',()=>{
 const car=makeGarageModel('e34'),signals=car.signalLenses[0],z=car.spec.rearZ;
 car.car.updateMatrixWorld(true);
 const ray=new Raycaster(),v=(x,y,z)=>new Vector3(x,y,z),first=(o,d)=>{
   ray.set(o,d);const hit=ray.intersectObject(car.car,true)[0];assert.ok(hit);return hit;
 };
 for(const s of [-1,1]){
   const amber=s<0?signals.left:signals.right;
   const rear=(x,y)=>first(v(s*x,y,z+1),v(0,0,-1)),side=(back,y)=>first(v(s*2,y,z-back),v(-s,0,0));
   assert.equal(rear(.40,.79).object.material,car.paint,'no false broad white upper lens');
   assert.equal(rear(.40,.697).object.material,car.tail,'separate boot-lid lamp');
   assert.equal(rear(.63,.764).object.material,amber);
   assert.equal(side(.155,.764).object.material,amber,'wing lens wraps at least 155 mm around the rear');
   assert.equal(side(.155,.695).object.material,car.tail);
   assert.equal(side(.278,.764).object.material,car.paint,'housing does not spill onto side doors');
   const corner=rear(.713,.764).point,inner=rear(.55,.764).point;
   assert.ok(inner.z-corner.z>.011,'station-to-station curvature, not flat stickers');
 }
 const rear=(x,y)=>first(v(x,y,z+1),v(0,0,-1));
 for(const y of [.640,.702])for(const x of [-.22,-.13,-.04,.05,.13,.22]){
   const p=rear(x,y);assert.ok(Math.abs((z-.011-(y-.674)*.095)-p.point.z)<.003,'real flat plate is visible end-to-end, no corner occlusion');
 }
 const tail=car.tail.emissiveIntensity;applyTurnSignals(car.signalLenses,1);
 assert.deepEqual(readTurnSignals(signals),[3.5,0]);assert.equal(car.tail.emissiveIntensity,tail);
});
