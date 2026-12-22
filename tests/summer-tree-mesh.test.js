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

test('summer birch atlas has real foliage gaps, an opaque trunk and one shared depth-writing material',async()=>{
 const {birchFanUV,BIRCH_ATLAS_WIDTH:w,BIRCH_ATLAS_HEIGHT:h,BIRCH_BARK_UV,paintBirchAtlas,getSummerBirchMaterial}=await import('../src/birch-foliage.js');
 const image=paintBirchAtlas();
 assert.equal(image.length,131072);assert.deepEqual(paintBirchAtlas(),image);
 const at=(x,y)=>(y*w+x)*4;
 for(let tile=0;tile<4;tile++){
   let canopy=0;
   for(let j=0;j<64;j++)for(let i=0;i<64;i++){
     if(image[at(tile*64+i,j)+3]>=77)canopy++;
     if(i===0||i===63||j===0||j===63)assert.equal(image[at(tile*64+i,j)+3],0,'Atlas tiles must not bleed across their edges');
   }
   assert.ok(canopy>4096*.43&&canopy<4096*.63);
   const from=birchFanUV(tile,0,0),to=birchFanUV(tile,1,1);
   assert.ok(from[0]>=tile/4&&to[0]<(tile+1)/4&&from[1]>0&&to[1]<.5);
 }
 const bark=at(Math.floor(BIRCH_BARK_UV[0]*w),Math.floor(BIRCH_BARK_UV[1]*h));
 assert.deepEqual([...image.slice(bark,bark+4)],[255,255,255,255]);
 const mat=getSummerBirchMaterial();
 assert.equal(mat,getSummerBirchMaterial());
 assert.deepEqual(mat.map.image.data,image);
 assert.equal(mat.alphaTest,.30);assert.equal(mat.transparent,false);assert.equal(mat.depthWrite,true);
 assert.equal(mat.map.generateMipmaps,true);
 const assets=getSummerAssets(), birches=new Set([...assets.birch,assets.birchFar]);
 for(const [mesh,limit] of [...assets.birch.map(g=>[g,840]),[assets.birchFar,290]]){
   assert.ok(mesh.index.count/3<=limit);
   const uv=mesh.getAttribute('uv');
   assert.equal(uv.count,mesh.getAttribute('position').count);
   assert.ok(uv.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
   assert.ok([...uv.array].some(v=>v===.75),'Trunk remains opaque in the same geometry draw');
 }
 for(const tile of [0,5,9,10,12,16]){
   for(const chunk of [createSummerChunk(tile,true),createSummerChunk(tile,false)]){
     for(const m of chunk.children.filter(o=>birches.has(o.geometry)))assert.equal(m.material,mat);
     assert.ok(chunk.children.filter(o=>o.material===mat).length<=3);
   }
 }
});
