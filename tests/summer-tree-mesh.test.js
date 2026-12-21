import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {getSummerAssets} from '../src/summer-assets.js';
import {growSummerTree} from '../src/summer-trees.js';
import {createSummerChunk} from '../src/summer-map.js';

function components(geometry){
 const idx=geometry.index.array,p=geometry.getAttribute('position'),id=Array.from({length:p.count},(_,i)=>i);
 const find=i=>id[i]===i?i:(id[i]=find(id[i]));
 for(let i=0;i<idx.length;i+=3){const k=find(idx[i]);id[find(idx[i+1])]=k;id[find(idx[i+2])]=k;}
 const bounds=new Map();
 for(let i=0;i<id.length;i++){
   const k=find(i);
   if(!bounds.has(k))bounds.set(k,new Box3());
   bounds.get(k).expandByPoint(new Vector3().fromBufferAttribute(p,i));
 }
 return [...bounds.values()];
}
test('summer trees have branch-supported crowns, bounded canopy envelopes and cheaper distant meshes',()=>{
 const assets=getSummerAssets(),meshes=[
   [assets.birch[0],1668], [assets.birch[1],1668], [assets.birchFar,1068],
   [assets.pine,1000], [assets.pineFar,360]
 ];
 for(const [mesh,oldBudget] of meshes){
   const p=mesh.getAttribute('position'),n=mesh.getAttribute('normal'),c=mesh.getAttribute('color');
   assert.equal(p.count,c.count);assert.equal(p.count,n.count);
   assert.ok(mesh.index.count/3<=oldBudget);
   assert.ok([p,n,c].every(a=>a.array.every(Number.isFinite)));
   mesh.computeBoundingBox();const {min,max}=mesh.boundingBox;
   assert.ok(min.y>-.005&&min.y<.005);
   assert.ok(max.y>.94&&max.y<1.10);
   assert.ok(Math.max(Math.abs(min.x),Math.abs(max.x),Math.abs(min.z),Math.abs(max.z))<.38);
   const parts=components(mesh),attached=parts.filter(b=>b.min.y<.005);
   assert.equal(attached.length,1);
   for(let j=0;j<attached.length;j++){
     const shell=attached[j].clone().expandByScalar(.012);
     for(const b of parts)if(!attached.includes(b)&&shell.intersectsBox(b))attached.push(b);
   }
   assert.equal(attached.length,parts.length);
 }
 assert.ok(assets.birchFar.index.count<assets.birch[0].index.count*.42);
 assert.ok(assets.pineFar.index.count<assets.pine.index.count*.42);
 assert.notDeepEqual(assets.birch[0].getAttribute('position').array,assets.birch[1].getAttribute('position').array);
 assert.deepEqual(growSummerTree(48,'birch').getAttribute('position').array,assets.birch[0].getAttribute('position').array);
});
test('both tree detail tiers share instanced meshes between summer chunks',()=>{
 const assets=getSummerAssets(),models=new Set([...assets.birch,assets.pine,assets.birchFar,assets.pineFar]);
 for(const mobile of [false,true]){
   let sceneTrees=0;
   for(const i of [1,2,6,8,17]){
     const group=createSummerChunk(i,mobile);
     const trees=group.children.filter(o=>models.has(o.geometry));
     assert.ok(trees.length<=5);
     for(const tree of trees){
       assert.ok(tree.isInstancedMesh&&tree.frustumCulled);
       if(mobile)assert.ok(!tree.castShadow);
       sceneTrees+=tree.count;
     }
   }
   assert.ok(sceneTrees>30);
 }
});
