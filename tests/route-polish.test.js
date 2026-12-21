import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CHUNK,sampleRoad,terrainElevation,worldPoint} from '../src/road.js';
import {stopSite,addRouteStop} from '../src/route-stops.js';
import {sampleSummerRoad} from '../src/season.js';
import {createSummerRoadPaint} from '../src/summer-road-paint.js';

test('summer edge paint touches the road at every station and joins its neighbour on both edges',()=>{
 const make=(i)=>{
   const start=i*CHUNK,ox=sampleSummerRoad(start).x;
   return createSummerRoadPaint(start,sampleSummerRoad,(s,x,h,r)=>{
     const p=worldPoint(s,x,h,r);return [p[0]-ox,p[1],p[2]+start];
   });
 };
 for(const i of [-50,0,1,77,125000]){
   const geom=make(i).geometry,verts=geom.getAttribute('position'),next=make(i+1).geometry.getAttribute('position');
   assert.equal(geom.index.count/3,200); // v0.5.2 drew 360 box triangles per tile.
   for(const [side,base] of [[-1,0],[1,82]])for(let q=0;q<41;q++)for(let band=0;band<2;band++){
     const k=base+q*2+band,s=i*CHUNK+q*2,h=sampleSummerRoad(s);
     const expected=worldPoint(s,side*(h.width*.5-.19)+(band-.5)*.098,.001,h);
     const local=[expected[0]-sampleSummerRoad(i*CHUNK).x,expected[1],expected[2]+i*CHUNK];
     assert.ok(Math.hypot(verts.getX(k)-local[0],verts.getY(k)-local[1],verts.getZ(k)-local[2])<1e-5);
     if(q===40){
       const ax=sampleSummerRoad((i+1)*CHUNK).x-sampleSummerRoad(i*CHUNK).x,j=base+band;
       assert.ok(Math.hypot(verts.getX(k)-ax-next.getX(j),verts.getY(k)-next.getY(j),verts.getZ(k)+CHUNK-next.getZ(j))<1e-5);
     }
   }
 }
});
test('roadside stops are sparse, deterministic, clear of the lane and reuse one seasonal draw',()=>{
 const point=(s,o,y)=>[o,y,-s];const seen=new Set(),geometries=new Map();
 for(const season of ['winter','summer'])for(let region=-20;region<20;region++){
   const indices=Array.from({length:16},(_,i)=>region*16+i);
   const sites=indices.map(index=>[index,stopSite(index,season)]).filter(x=>x[1]);
   assert.equal(sites.length,1);const [index,site]=sites[0];
   assert.ok(site.s-index*CHUNK>=20&&site.s-index*CHUNK<=60);assert.deepEqual(site,stopSite(index,season));
   assert.ok(site.verge>3);
   const group=new T.Group();
   const opts={index,season,group,road:sampleRoad,terrain:terrainElevation,point};
   const m=addRouteStop(opts);assert.equal(group.children.length,1);
   assert.ok(m.isInstancedMesh&&m.count===1&&m.frustumCulled&&!m.castShadow);
   assert.ok(m.geometry.getAttribute('position').count/3<1400);
   if(geometries.has(season))assert.equal(m.geometry,geometries.get(season));else geometries.set(season,m.geometry);
   seen.add(m.geometry);
 }
 assert.equal(seen.size,2);
});
test('the shelter clears intersecting instances without resampling the rest of the landscape',()=>{
 const opts={group:new T.Group(),index:0,season:'summer',road:()=>({width:8,heading:0}),terrain:()=>0,point:(s,o,y)=>[o,y,-s]};
 const site=stopSite(0,'summer'),obstacles=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial(),2);
 const far=new T.Matrix4().makeTranslation(19,.5,-site.s-14);
 obstacles.setMatrixAt(0,new T.Matrix4().makeTranslation(4+site.verge,.5,-site.s));
 obstacles.setMatrixAt(1,far);obstacles.setColorAt(0,new T.Color(0xff0000));obstacles.setColorAt(1,new T.Color(0x0033ff));
 opts.group.add(obstacles);addRouteStop(opts);
 assert.equal(obstacles.count,1);const got=new T.Matrix4();obstacles.getMatrixAt(0,got);assert.ok(got.equals(far));
 const tint=new T.Color();obstacles.getColorAt(0,tint);assert.equal(tint.getHex(),0x0033ff);
});
