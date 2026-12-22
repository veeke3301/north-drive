import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CHUNK,sampleRoad as road,worldPoint,terrainElevation as natural} from '../src/road.js';
import {winterCreekSite,winterChannel,winterCreekGround as ground,winterCreekDriveHeight as driveHeight,addWinterCreek} from '../src/winter-creek.js';
import {pondSite} from '../src/roadside-pond.js';
import {planUtilityTile} from '../src/rural-utility-lines.js';
import {planWinterCurveGuides} from '../src/winter-curve-guides.js';
import {vegetation} from '../src/vegetation.js';
import {planWinterForestDepth} from '../src/winter-forest-depth.js';
import {routePanelSite} from '../src/route-panels.js';

function setup(c,mobile){
 const start=c.index*CHUNK,ox=road(start).x;
 return {group:new T.Group(),c,mobile,point(s,o,y,h=road(s)){
   const [x,v,z]=worldPoint(s,o,y,h);return [x-ox,v,z+start];}};
}
test('frozen creeks vary independently of the tier, stay rare and never stack two pieces of village/route infrastructure',()=>{
 let occupied=0,local=new Set();
 for(const start of [0,1880000]){const blocks=new Set();
   for(let i=start;i<start+1420;i++){const c=winterCreekSite(i);if(!c)continue;
     assert.deepEqual(c,winterCreekSite(i));occupied++;local.add(i%28);
     assert.ok(!blocks.has(Math.floor(i/28)));blocks.add(Math.floor(i/28));
     assert.equal(pondSite(i,'winter',road,natural),null);assert.equal(routePanelSite(i,'winter'),null);
     assert.equal(planUtilityTile(i,'winter',road).sections.length,0);assert.equal(planWinterCurveGuides(i).length,0);
     assert.ok(i!==1&&c.s-i*CHUNK>27&&c.s-i*CHUNK<31);assert.ok(Math.abs(road(c.s).grade)<.064);
     assert.ok([5,42].every(at=>Math.abs(at+i*CHUNK-c.s)>9.7));
   }
 }
 assert.ok(occupied>75&&occupied<110);assert.equal(local.size,4);assert.ok(winterCreekSite(5));
 for(const i of [NaN,-1,0,1,2,4])assert.equal(winterCreekSite(i),null);
});
test('channel and banks are tile-local, unaffected at both rows used for seam normals, with an open span and frozen bed',()=>{
 for(let i=0;i<560;i++){
   const c=winterCreekSite(i);if(!c)continue;
   for(const o of [-83,-71,-44,-20,-9,0,4.2,33,56,74,83]){
     for(const ds of [-2,0,2,CHUNK-2,CHUNK,CHUNK+2]){const s=i*CHUNK+ds;assert.equal(ground(c,s,o),natural(s,o));}
     const ch=winterChannel(c,o);
     for(const k of [-1.90,1.90]){const s=ch.s+k*ch.w;assert.equal(ground(c,s,o),natural(s,o));}
     if(Math.abs(o)<=70){const h=road(ch.s);assert.ok(h.y+ground(c,ch.s,o,natural,h)<c.level-.63); }
     if(Math.abs(o)>82){const h=road(ch.s);assert.ok(h.y+ground(c,ch.s,o,natural,h)>c.level+.09);}
   }
   for(let dz=-13;dz<=13;dz++){const s=c.s+dz,h=road(s);
     for(const f of [-1.0,-.7,0,.7,1.0])assert.equal(driveHeight(c,s,f*h.width*.5,natural,h),natural(s,f*h.width*.5,h));
   }
   for(const o of [-32,-22,-12,12,22,32]){const s=winterChannel(c,o).s,h=road(s);assert.ok(Math.abs(h.y+driveHeight(c,s,o,natural,h)-c.level-.008)<1e-10);}
 }
});
test('two opaque batches only; no false holes across the roadway, lower LOD sheet, retired geometries shared-material-safe',()=>{
 const c=winterCreekSite(5),desktop=setup(c,false),mobile=setup(c,true),a=addWinterCreek(desktop),b=addWinterCreek(mobile);
 assert.equal(a.water.material,b.water.material);assert.equal(a.bridge.material,b.bridge.material);
 assert.notEqual(a.water.geometry,b.water.geometry);assert.notEqual(a.bridge.geometry,b.bridge.geometry);
 assert.ok(a.water.geometry.index.count>b.water.geometry.index.count);
 for(const {water,bridge} of [a,b]){
   assert.ok(water.geometry.index.count/3<=650);assert.ok(bridge.geometry.index.count/3<=1400);
   for(const m of [water,bridge])assert.ok(!m.castShadow&&m.receiveShadow&&!m.material.transparent&&m.geometry.boundingSphere);
   const p=water.geometry.attributes.position;
   for(let j=0;j<p.count;j++)assert.ok(Math.abs(p.getY(j)-c.level)<.000003);
   // All rails and snow caps above road height are fully outside either lane.
   const v=bridge.geometry.attributes.position,ox=road(c.index*CHUNK).x,start=c.index*CHUNK;
   for(let j=0;j<v.count;j++){
     const x=v.getX(j)+ox,z=v.getZ(j)-start;let s=-z;
     for(let q=0;q<12;q++){const h=road(s),o=(x-h.x)/Math.cos(h.heading);s=-z-Math.sin(h.heading)*o;}
     const h=road(s),o=(x-h.x)/Math.cos(h.heading);
     if(v.getY(j)>h.y+.035)assert.ok(Math.abs(o)-h.width*.5>.19);
   }
   let evicted=0;for(const m of [water,bridge]){m.geometry.addEventListener('dispose',()=>evicted++);m.geometry.dispose();}
   assert.equal(evicted,2);
 }
 assert.equal(addWinterCreek({c:null}),null);
});
test('tall trees and incidental clutter are cleared from the full-width stream without changing outlying instances or their tints',()=>{
 const c=winterCreekSite(5),args=setup(c,true),geo=new T.BoxGeometry(1,8,1),mesh=new T.InstancedMesh(geo,new T.MeshBasicMaterial(),2),M=new T.Matrix4(),o=21;
 const ch=winterChannel(c,o),a=args.point(ch.s,o,0),b=args.point(ch.s+23,o,0);
 mesh.setMatrixAt(0,M.makeTranslation(a[0],a[1]+4,a[2]));mesh.setMatrixAt(1,M.makeTranslation(b[0],b[1]+4,b[2]));
 mesh.setColorAt(0,new T.Color(0xff0000));mesh.setColorAt(1,new T.Color(0x00ff00));args.group.add(mesh);
 addWinterCreek({...args,vegetation:[geo]});const t=new T.Color();mesh.getColorAt(0,t);
 assert.equal(mesh.count,1);assert.equal(t.getHex(),0x00ff00);
});
test('the frozen channel is open under the whole width of the bridge, with a deck overhead rather than a solid snow mound',()=>{
 const c=winterCreekSite(5),args=setup(c,false),{bridge}=addWinterCreek(args),h=road(c.s),Y=c.level+.39;
 const a=new T.Vector3(...args.point(c.s,-14,Y-h.y,h)),b=new T.Vector3(...args.point(c.s,14,Y-h.y,h));
 const ray=new T.Raycaster(a,b.clone().sub(a).normalize(),0,a.distanceTo(b));bridge.updateMatrixWorld(true);
 assert.equal(ray.intersectObject(bridge).length,0);
 for(const o of [-3,0,3]){const v=new T.Vector3(...args.point(c.s,o,Y-h.y,h));ray.set(v,new T.Vector3(0,1,0));
   const hits=ray.intersectObject(bridge);assert.ok(hits.length&&hits[0].point.y<h.y-.20);}
});

test('actual deep spruce silhouettes are filtered at a wooded creek without stripping distant crowns elsewhere',()=>{
 for(const mobile of [false,true]){
   const c=winterCreekSite(33),args=setup(c,mobile),trees=planWinterForestDepth({index:c.index,mobile,allowed:true});
   const geo=vegetation.spruceDepth,mesh=new T.InstancedMesh(geo,new T.MeshBasicMaterial(),trees.length);
   for(const [j,t] of trees.entries()){
     const d=new T.Object3D();d.scale.set(t.width,t.height,t.width);d.rotation.set(0,t.yaw,t.lean);
     d.position.set(...args.point(t.s,t.offset,ground(c,t.s,t.offset,natural,t.h)-.02,t.h));d.updateMatrix();mesh.setMatrixAt(j,d.matrix);
   }
   args.group.add(mesh);const {water}=addWinterCreek(args); // production defaults
   assert.ok(mesh.count>0&&mesh.count<trees.length,'must cut only trees beside the real ice');
   geo.computeBoundingBox();const M=new T.Matrix4(),bounds=new T.Box3(),p=water.geometry.attributes.position,arr=water.geometry.index.array;
   for(let j=0;j<mesh.count;j++){
     mesh.getMatrixAt(j,M);bounds.copy(geo.boundingBox).applyMatrix4(M);
     for(let k=0;k<arr.length;k+=3){const t=new T.Triangle(...[0,1,2].map(n=>new T.Vector3().fromBufferAttribute(p,arr[k+n])));assert.ok(!bounds.intersectsTriangle(t));}
   }
 }
});
