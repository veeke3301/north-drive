import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MeshStandardMaterial,Raycaster,Vector3,Box3} from 'three';
import {makeE34Wheel,E34_RIM} from '../src/e34-wheel.js';

const mats={dark:new MeshStandardMaterial(),metal:new MeshStandardMaterial()};
test('E34 sport wheel has two side spokes and one low spoke, with open dial and diagonal windows',()=>{
 const wheel=makeE34Wheel(mats);wheel.updateMatrixWorld(true);
 const hit=(x,y)=>new Raycaster(new Vector3(x,y,.23),new Vector3(0,0,-1),0,.41)
   .intersectObject(wheel,true).map(h=>h.object.name);
 for(const side of [-1,1]){
   assert.ok(hit(side*.119,.013).includes(side<0?'left-spoke':'right-spoke'));
   assert.deepEqual(hit(side*.099,-.078),[],'Open space, not the old lower diagonal spoke');
 }
 assert.ok(hit(0,-.121).includes('lower-spoke'));
 assert.deepEqual(hit(0,.106),[],'The live dial remains unobstructed above the pad');
 assert.ok(hit(.04,-.029).includes('sculpted-horn-pad'));
 assert.ok(!hit(.065,-.066).includes('sculpted-horn-pad'),'Horn pad narrows toward its base');
 const count=wheel.children.reduce((s,m)=>s+(m.geometry.index?.count||m.geometry.getAttribute('position').count)/3,0);
 assert.ok(count<4500);
});
test('rim grips and shell width retain the stock contact envelope at all steering angles',()=>{
 const wheel=makeE34Wheel(mats),rim=wheel.getObjectByName('stitched-rim'),v=new Vector3();
 const {radius:r,verticalScale:k}=E34_RIM,pos=rim.geometry.getAttribute('position');
 for(let i=0;i<80;i++){
   const a=2*Math.PI*i/80;
   const c=new Vector3(r*Math.cos(a),r*k*Math.sin(a),.003*Math.sin(2*a));
   for(let j=0;j<12;j++)assert.ok(Math.abs(v.fromBufferAttribute(pos,i*12+j).distanceTo(c)-.018)<.0008);
 }
 const b=new Box3().setFromObject(wheel);
 assert.ok(Math.abs(b.max.x-.191)<.001&&Math.abs(b.min.x+.191)<.001);
 assert.ok(b.max.z<.045&&b.min.z>-.027);
});
