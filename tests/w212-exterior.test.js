import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3, Vector3} from 'three';
import {makeGarageModel} from '../src/garage-models.js';
import {W212_EXT_REFERENCES,w212Depth} from '../src/w212-detail.js';

test('facelift W212 sedan has its own exterior geometry and independent functional lamps',()=>{
 const a=makeGarageModel('w212'), b=makeGarageModel('w212');
 assert.equal(a.reference,W212_EXT_REFERENCES);
 assert.ok(a.reference.manufacturer.includes('mercedes-benz.jp'));
 assert.notEqual(a.tail,b.tail);
 assert.notEqual(a.lamps[0],b.lamps[0]);
 assert.equal(a.lamps[0].name,'W212 LED guide');
 assert.equal(a.tail.name,'W212 rear light');
 const bounds=new Box3().setFromObject(a.car,true),size=bounds.getSize(new Vector3());
 assert.ok(Math.abs(size.z-4.892)<.004 && Math.abs(size.x-2.071)<.008);
 assert.ok(Math.abs(a.dimensions.width-1.873)<.002 && Math.abs(a.dimensions.height-1.466)<.002);
 // Front and rear each have material ranges reserved behind the lens layers.
 assert.ok(w212Depth(.76,0,true)>.055 && w212Depth(.7,0,false)<-.05);
 assert.equal(w212Depth(.76,1,true),0);
 const names=new Set();let triangles=0;
 a.car.traverse(o=>{if(o.isMesh){names.add(o.material.name);triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;}});
 for(const name of ['deep recess','LED guide','brushed alloy','rear light','smoked optical bezel'])assert.ok(names.has('W212 '+name));
 assert.ok(triangles<22000);
});
