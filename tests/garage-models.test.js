import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { makeGarageModel,setWheelStyle } from '../src/garage-models.js';
import { VEHICLES } from '../src/vehicles.js';

test('five original car bodies have distinct, batched and bounded geometry', () => {
  const shapeCounts=new Set(),dimensions=new Set(),wheelbases=new Set();
  for(const {id} of VEHICLES){
    const model=makeGarageModel(id);
    assert.ok(model.car.isGroup && model.paint.isMeshStandardMaterial);
    assert.equal(model.wheels.length,4);
    assert.equal(model.wheels.filter(o=>o.front).length,2);
    const distances=model.wheels.map(w=>w.hub.position.z);
    const wheelbase=Math.max(...distances)-Math.min(...distances);
    assert.ok(wheelbase>2.3&&wheelbase<3.2);
    wheelbases.add(wheelbase.toFixed(3));
    const sizes=new Box3().setFromObject(model.car,true).getSize(new Vector3()).toArray();
    assert.ok(sizes[0]>1.5&&sizes[1]>1.2&&sizes[2]>4);
    dimensions.add(sizes.map(x=>x.toFixed(3)).join(','));
    let meshCount=0,painted=0,tris=0;
    model.car.traverse(mesh=>{
      if(!mesh.isMesh)return;meshCount++;
      if(mesh.material===model.paint)painted++;
      const vertices=mesh.geometry.attributes.position.count;
      assert.ok(vertices>=3);
      tris+=(mesh.geometry.index?.count||vertices)/3;
    });
    assert.ok(meshCount<50&&painted>=2);
    assert.ok(tris>6000&&tris<22000);
    shapeCounts.add(tris);
  }
  assert.equal(dimensions.size,5);
  assert.equal(wheelbases.size,5);
  assert.equal(shapeCounts.size,5);
});

test('mesh and split rims have distinct lightweight topology and retain factory objects and tire rotation',()=>{
  const [left,,right]=makeGarageModel('priora').wheels;
  const factory=[...left.tire.children];
  left.tire.rotation.x=.675;
  assert.equal(setWheelStyle(left,'mesh'),'mesh');
  const mesh=left.tire.getObjectByName('rim-mesh');
  assert.equal(left.tire.children.length,2);
  assert.equal(left.tire.children[0],factory[0]);
  assert.equal(mesh.children.length,4);
  assert.ok(mesh.children[2].geometry.attributes.position.count<=600);
  assert.equal(left.tire.rotation.x,.675);
  assert.equal(setWheelStyle(left,'split'),'split');
  const split=left.tire.getObjectByName('rim-split');
  assert.equal(mesh.parent,null);
  assert.equal(split.children.length,4);
  assert.notEqual(mesh.children[2].geometry.attributes.position.count,split.children[2].geometry.attributes.position.count);
  assert.notEqual(mesh.children[2].material.color.getHex(),split.children[2].material.color.getHex());
  assert.equal(setWheelStyle(right,'split'),'split');
  const rightSplit=right.tire.getObjectByName('rim-split');
  assert.equal(split.children[2].geometry,rightSplit.children[2].geometry);
  assert.ok(split.position.y>0&&rightSplit.position.y<0,'both rims face out');
  assert.equal(split.scale.y,-rightSplit.scale.y,'radial details mirror onto the opposite wheel');
  assert.equal(setWheelStyle(left,'mesh'),'mesh');
  assert.equal(left.tire.getObjectByName('rim-mesh'),mesh,'reuse cached objects on selection changes');
  assert.equal(setWheelStyle(left,'factory'),'factory');
  assert.deepEqual(left.tire.children,factory);
  assert.equal(setWheelStyle(left,'__proto__'),'factory');
  assert.equal(left.tire.rotation.x,.675);
});
