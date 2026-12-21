import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CHUNK,worldPoint} from '../src/road.js';
import {roadForSeason,terrainForSeason} from '../src/season.js';
import {addRoadsidePond,openPondGround,pondRadius,pondSeamHeight,pondSite,pondTerrain,setRoadsideWaterTime} from '../src/roadside-pond.js';
import {createSummerChunk} from '../src/summer-map.js';

test('a single seeded pond per 2.4 km leaves the existing road and drivable ground untouched',()=>{
 for(const season of ['summer','winter']){
   const road=roadForSeason(season),terrain=terrainForSeason(season);
   for(const region of [-65536,-2,-1,0,1,2,65536]){
     const indices=Array.from({length:30},(_,j)=>region*30+j);
     const ponds=indices.map(i=>pondSite(i,season,road,terrain)).filter(Boolean);
     assert.equal(ponds.length,1);const [pond]=ponds;
     assert.deepEqual(pond,pondSite(pond.index,season,road,terrain));
     for(const edge of [pond.index*CHUNK,(pond.index+1)*CHUNK]){
       for(let o=35;o<92;o++){
         assert.equal(pondTerrain(pond,edge,o*pond.side,terrain,road),terrain(edge,o*pond.side));
       }
     }
     for(const ds of [-40,-26,-13,0,13,26,40])for(const offset of [-34,-30,-16,-4,0,4,16,30,34]){
       const s=pond.s+ds;
       assert.equal(pondTerrain(pond,s,offset,terrain,road),terrain(s,offset));
       assert.ok(openPondGround(pond,s,offset));
     }
     assert.equal(pondRadius(pond,pond.s,pond.offset),0);
     assert.ok(!openPondGround(pond,pond.s,pond.offset));
     assert.ok(pondTerrain(pond,pond.s,pond.offset,terrain,road)+road(pond.s).y<pond.level-.8);
   }
 }
});

test('one shallow horizontal surface and one reed batch serve both graphics tiers',()=>{
 for(const season of ['summer','winter']){
   const road=roadForSeason(season),terrain=terrainForSeason(season);
   const index=season==='summer'?6:4,pond=pondSite(index,season,road,terrain);
   const offset=road(index*CHUNK).x,start=index*CHUNK;
   const point=(s,o,y,h)=>{
     const p=worldPoint(s,o,y,h);return [p[0]-offset,p[1],p[2]+start];
   };
   const ground=(s,o,h)=>pondTerrain(pond,s,o,terrain,road,h);
   for(const mobile of [true,false]){
     const group=new T.Group();
     assert.equal(addRoadsidePond({group,pond:null,road,terrain:ground,point,mobile}),null);
     const {water,batch}=addRoadsidePond({group,pond,road,terrain:ground,point,mobile});
     assert.equal(group.children.length,2);
     assert.ok(water.frustumCulled&&batch.frustumCulled&&!water.castShadow&&!batch.castShadow);
     assert.equal(water.geometry.index.count/3,mobile?28:40);
     assert.equal(batch.count,mobile?17:28);
     assert.ok(batch.geometry.index.count/3*batch.count<900);
     setRoadsideWaterTime(80,false);
     assert.equal(water.material.uniforms.phase.value,season==='summer'?2*Math.PI/3:0);
     setRoadsideWaterTime(89,true);
     assert.equal(water.material.uniforms.phase.value,0);
     const pos=water.geometry.getAttribute('position');
     for(let i=0;i<pos.count;i++)assert.ok(Math.abs(pos.getY(i)-pond.level)<1e-6);
   }
 }
});

test('raised detail on a pond tile meets the original adjoining terrain at sub-millimetre precision',()=>{
 const road=roadForSeason('summer'),groups=[5,6,7].map(i=>createSummerChunk(i,true));
 const [before,pool,after]=groups.map(x=>x.children[1].geometry.getAttribute('position'));
 const aCols=before.count/41,pCols=pool.count/41;assert.ok(pCols>aCols);
 const v=(p,k)=>new T.Vector3().fromBufferAttribute(p,k);
 const a=[...Array(aCols)].map((_,k)=>v(before,aCols*40+k).add(new T.Vector3(road(400).x,0,-400)));
 const b=[...Array(aCols)].map((_,k)=>v(after,k).add(new T.Vector3(road(560).x,0,-560)));
 for(let j=0;j<pCols;j++)for(const [target,row] of [[a,0],[b,40]]){
   const q=v(pool,row*pCols+j).add(new T.Vector3(road(480).x,0,-480));
   const distance=Math.min(...target.slice(1).map((c,k)=>new T.Line3(target[k],c).closestPointToPoint(q,true,new T.Vector3()).distanceTo(q)));
   assert.ok(distance<1e-5,`gap ${distance} at row ${row} and column ${j}`);
 }
 const s=x=>x*x;
 assert.equal(pondSeamHeight(80,2,0,[1,3],s),5);
 assert.equal(pondSeamHeight(48,2,0,[1,3],s),4);
});
