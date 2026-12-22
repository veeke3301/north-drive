import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {sampleRoad as road,worldPoint as point,terrainElevation as land} from '../src/road.js';
import {pondSite} from '../src/roadside-pond.js';
import {stopSite} from '../src/route-stops.js';
import {addWinterHomestead,homesteadTrackPlan,winterHomesteadSite} from '../src/winter-homestead.js';

const makePose=site=>{
 const h=road(site.s),p=point(site.s,site.offset,land(site.s,site.offset),h);
 return new T.Matrix4().makeRotationY(site.yaw).setPosition(...p);
};
test('one winter landmark clears the existing stop, pond, pavement, and neighbouring tile',()=>{
 for(let i=-500;i<=500;i++)assert.equal(Boolean(winterHomesteadSite(i)),i===1);
 const s=winterHomesteadSite(1),track=homesteadTrackPlan(s,makePose(s),point,road);
 assert.equal(s.s,139);assert.equal(stopSite(1,'winter'),null);assert.equal(pondSite(1,'winter',road,land),null);
 for(const a of [-1,1])for(const b of [-1,1])for(let i=0;i<=25;i++){
   const {s,o}=track(i/25,a,b);
   assert.ok(s>129&&s<138&&o>road(s).width*.5+.18);
 }
});

test('one house mesh clears only intersecting yard vegetation and has a lamp-free window shader',()=>{
 const site=winterHomesteadSite(1),pose=makePose(site),group=new T.Group();
 const g=new T.InstancedMesh(new T.BoxGeometry(.8,2,.8),new T.MeshStandardMaterial(),2);
 const roadSign=new T.InstancedMesh(new T.BoxGeometry(.2,2,.2),new T.MeshStandardMaterial(),1);
 g.name='scenery:scrub';roadSign.name='winter:curve-guides';
 g.setMatrixAt(0,pose.clone());g.setMatrixAt(1,pose.clone().multiply(new T.Matrix4().makeTranslation(19,0,0)));
 roadSign.setMatrixAt(0,pose.clone());group.add(g,roadSign);
 assert.equal(addWinterHomestead({group,index:0,point}),null);
 const mesh=addWinterHomestead({group,index:1,point});
 assert.ok(mesh.isMesh&&mesh.frustumCulled&&!mesh.castShadow);assert.equal(group.children.length,3);
 assert.equal(g.count,1);assert.equal(roadSign.count,1);
 assert.ok(mesh.geometry.index.count/3<2650);
 const baked=mesh.geometry.getAttribute('ndWindow');assert.equal(baked.count,mesh.geometry.getAttribute('position').count);
 assert.ok(baked.array.some(v=>v>0));assert.ok(baked.array.some(v=>v===0));
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <emissivemap_fragment>'};
 mesh.material.onBeforeCompile(shader);assert.match(shader.fragmentShader,/vNdWindow/);
});
