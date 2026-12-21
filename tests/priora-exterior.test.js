import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGarageModel} from '../src/garage-models.js';

test('early Priora saloon: separate wraparound rear quarter lamps, halogen fronts and isolated lamp state',()=>{
 const a=makeGarageModel('priora'), b=makeGarageModel('priora');
 assert.notEqual(a.tail,b.tail);
 assert.notEqual(a.lamps[0],b.lamps[0]);
 assert.ok(a.reference.front.includes('2170'));
 for(const [which,material] of [['rear',a.tail],['front',a.lamps[0]]]){
  const pos=[];
  a.car.traverse(mesh=>{
   if(mesh.material!==material)return;
   const p=mesh.geometry.attributes.position;
   for(let i=0;i<p.count;i++)pos.push([p.getX(i),p.getY(i),p.getZ(i)]);
  });
  assert.ok(pos.length>=50);
  const x=pos.map(v=>v[0]),z=pos.map(v=>v[2]);
  assert.ok(Math.max(...x)>.62 && Math.min(...x)<-.62);
  assert.ok(Math.min(...x.map(Math.abs))>.32,'lights must leave the central grille/trunk free');
  assert.ok(Math.max(...z)-Math.min(...z)>.065,'light follows the rounded quarter');
  assert.ok(which==='rear'?Math.min(...z)>1.9:Math.max(...z)<-1.8);
 }
});
