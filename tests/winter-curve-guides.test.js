import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {CHUNK,sampleRoad} from '../src/road.js';
import {addWinterCurveGuides,chevronShape,measureWinterBend,planWinterCurveGuides} from '../src/winter-curve-guides.js';

test('bend direction and sign owners agree across positive and negative chunks',()=>{
 const groups=new Map(),claimed=new Set();
 for(let i=-650;i<=650;i++){
   const boards=planWinterCurveGuides(i);
   assert.ok(boards.length<=4);
   for(const g of boards){
     assert.ok(g.s>=i*CHUNK&&g.s<(i+1)*CHUNK);
     assert.equal(g.turn,Math.sign(measureWinterBend(g.peak)));assert.equal(g.side,-g.turn);
     assert.ok(Math.abs(Math.abs(g.offset)-sampleRoad(g.s).width*.5-1.68)<1e-8);
     const key=g.peak+':'+g.s;assert.ok(!claimed.has(key));claimed.add(key);
     groups.set(g.peak,1+(groups.get(g.peak)||0));
   }
 }
 assert.ok(groups.size>200&&groups.size<265);
 const sequence=[...groups.keys()].sort((a,b)=>a-b);
 for(let j=1;j<sequence.length;j++)assert.ok(sequence[j]-sequence[j-1]>152);
 const first=[...planWinterCurveGuides(0),...planWinterCurveGuides(1)];
 assert.deepEqual(first.map(g=>g.s),[57,76,96,114]);assert.ok(first.every(g=>g.turn===-1&&g.side===1));
 assert.equal(first.filter(g=>g.doubles).length,1);
});

test('visible signs batch one mesh per chunk without casting extra shadows',()=>{
 const right=chevronShape(1),left=chevronShape(-1);
 assert.deepEqual(left,right.map(([x,y])=>[-x,y]));
 assert.ok(right[2][0]>right[5][0]&&left[2][0]<left[5][0]);
 for(const i of [0,1,2,-1]){
   const g=new Group(),mesh=addWinterCurveGuides({group:g,index:i,point:(s,o,y)=>[o,y,-s]});
   assert.equal(g.children.length,mesh?1:0);
   if(mesh){
     assert.ok(mesh.frustumCulled&&!mesh.castShadow&&mesh.material.vertexColors);
     assert.ok(mesh.geometry.index.count/3<=352);
   }
 }
});
