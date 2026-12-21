import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { makeGarageModel } from '../src/garage-models.js';
import { VEHICLES, DEFAULT_VEHICLE_ID } from '../src/vehicles.js';

test('the four new models have distinct three-dimensional bodies, wheelbases and topology', () => {
  const shapeCounts=new Set(),dimensions=new Set(),wheelbases=new Set();
  for(const {id} of VEHICLES.filter(v=>v.id!==DEFAULT_VEHICLE_ID)){
    const model=makeGarageModel(id);
    assert.ok(model.car.isGroup && model.paint.isMeshStandardMaterial);
    assert.equal(model.wheels.length,4);
    assert.equal(model.wheels.filter(o=>o.front).length,2);
    const distances=model.wheels.map(w=>w.hub.position.z);
    const wheelbase=Math.max(...distances)-Math.min(...distances);
    assert.ok(wheelbase>2.3&&wheelbase<3.2);
    wheelbases.add(wheelbase.toFixed(2));
    const sizes=new Box3().setFromObject(model.car).getSize(new Vector3()).toArray();
    assert.ok(sizes[0]>1.5&&sizes[1]>1.2&&sizes[2]>4);
    dimensions.add(sizes.map(x=>x.toFixed(2)).join(','));
    let meshCount=0, painted=0;
    model.car.traverse(mesh=>{
      if(!mesh.isMesh)return;
      meshCount++;
      if(mesh.material===model.paint)painted++;
      assert.ok(mesh.geometry.attributes.position.count>=3);
    });
    assert.ok(meshCount>50&&painted>=2);
    shapeCounts.add(meshCount);
  }
  assert.equal(dimensions.size,4);
  assert.equal(wheelbases.size,4);
  assert.equal(shapeCounts.size,4);
});
