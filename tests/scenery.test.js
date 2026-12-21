import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { CHUNK,sampleRoad } from '../src/road.js';
import { addChunkScenery,addScenery,planScenery } from '../src/scenery.js';

const point=(s,o,y)=>[o,y,-s];

test('scenery deterministically varies by chunk and controller season',()=>{
 const opts={index:0,point};
 assert.deepEqual(planScenery(opts),planScenery(opts));
 assert.notDeepEqual(planScenery(opts),planScenery({...opts,index:1}));
 const summer=planScenery({...opts,season:'summer'});
 assert.ok(summer.flowers.length>0);
 assert.equal(planScenery(opts).flowers.length,0);
 const winter=planScenery(opts);
 assert.ok(winter.grass.length>20 && winter.rocks.length>5 && winter.props.length>10);
});

test('scenery stays within its chunk, clear of the route, and within operating budgets',()=>{
 for(let index=-15;index<35;index++)for(const mobile of [false,true])for(const season of ['winter','summer']){
   const bins=planScenery({index,mobile,season,point});
   const totals=Object.values(bins).flat();
   assert.ok(totals.length<=(mobile?151:270));
   assert.ok(bins.flowers.length<=(mobile?16:30));
   for(const {at:[x,y,z],size} of totals){
     assert.ok([x,y,z,...size].every(Number.isFinite));
     assert.ok(-z>=index*CHUNK&&-z<=(index+1)*CHUNK);
     assert.ok(Math.abs(x)>sampleRoad(-z).width*.5+1.4);
     assert.ok(size.every(v=>v>0));
   }
 }
});

test('season adapter controls scenery offsets and local elevation; chunks share only instanced geometry',()=>{
 const road=s=>({...sampleRoad(s),width:28,heading:.4});
 const terrain=()=>5;
 const bins=planScenery({index:0,mobile:true,season:'summer',road,terrain,point});
 assert.ok(Object.values(bins).flat().every(e=>Math.abs(e.at[0])>15.4&&e.at[1]>=4.9));
 const options={index:0,mobile:true,season:'summer',road,terrain,point};
 const a=new Group(),b=new Group();
 assert.deepEqual(addScenery({...options,group:a}),addChunkScenery(b,options));
 assert.ok(a.children.length<=6);
 for(let i=0;i<a.children.length;i++){
   const m=a.children[i],n=b.children[i];
   assert.ok(m.isInstancedMesh&&n.isInstancedMesh);
   assert.equal(m.geometry,n.geometry);
   assert.notEqual(m.instanceMatrix,n.instanceMatrix);
   assert.ok(!m.castShadow);
 }
});
