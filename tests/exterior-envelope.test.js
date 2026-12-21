import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { makeGarageModel } from '../src/garage-models.js';
import { EXTERIOR_SPECS } from '../src/exterior-specs.js';

// Body shell dimensions exclude mirrors. Sources: BMW Group Classic M5 Story
// E34 data sheet; BMW Group press kit 08/2017 M5 F90; LADA 2170 brochure;
// Toyota 75 Years vehicle lineage 8th-gen Mark II; 2015 MBUSA E-Class manual
// E63 AMG S 4MATIC sedan length, height and wheelbase.
const nominal={
 e34:[4.720,1.751,1.392,2.761],
 priora:[4.350,1.680,1.420,2.492],
 f90:[4.965,1.903,1.473,2.982],
 jzx100:[4.760,1.755,1.400,2.730],
 w212:[4.892,1.873,1.466,2.874]
};
const close=(actual,target,tolerance,label)=>{
 assert.ok(Math.abs(actual-target)<=tolerance,label+': '+actual+' vs '+target);
};

test('five rendered body shells and actual hub centers meet the correct trim envelope',()=>{
 for(const [id,values] of Object.entries(nominal)){
   const rig=makeGarageModel(id),spec=EXTERIOR_SPECS[id];
   for(const [i,key] of ['length','width','height','wheelbase'].entries()){
     close(spec[key],values[i],0.001,id+' published/approximate target '+key);
     close(rig.dimensions[key],values[i],0.0015,id+' measured shell '+key);
   }
   assert.equal(rig.wheels.length,4);
   const front=rig.wheels.filter(w=>w.front),rear=rig.wheels.filter(w=>!w.front);
   assert.equal(front.length,2);
   assert.equal(rear.length,2);
   const track=axle=>Math.abs(axle[0].hub.position.x-axle[1].hub.position.x);
   close(track(front),spec.frontTrack,0.001,id+' actual front track');
   close(track(rear),spec.rearTrack,0.001,id+' actual rear track');
   close(rear[0].hub.position.z-front[0].hub.position.z,spec.wheelbase,0.001,id+' actual axle positions');
   const [w,h,l]=new Box3().setFromObject(rig.car,true).getSize(new Vector3()).toArray();
   close(h,spec.height,.022,id+' assembled height');
   close(l,spec.length,.012,id+' assembled length incl. bumper and trim');
   assert.ok(w>spec.width&&w<spec.width+.34,id+' separate mirrored full width');
 }
});
