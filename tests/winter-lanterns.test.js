import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {sampleRoad,CHUNK} from '../src/road.js';
import {createWinterLanterns,lanternSite} from '../src/winter-lanterns.js';

test('one clear lantern approach per existing winter stop and none on summer routes',()=>{
 for(let r=-128;r<=128;r++){
   const hits=Array.from({length:16},(_,i)=>r*16+i).map(i=>[i,lanternSite(i)]).filter(x=>x[1]);
   assert.equal(hits.length,1);
   const [idx,site]=hits[0];assert.equal(site.stop-site.s,7.5);
   assert.ok(site.s>=idx*CHUNK+20&&site.s<idx*CHUNK+60);
   assert.ok(Math.abs(site.offset-sampleRoad(site.s).width*.5-2.55)<1e-10);
   assert.equal(lanternSite(idx,'summer'),null);
 }
 assert.equal(lanternSite(0).s,46.5);
});
test('the nearest streamed lantern reuses one shadowless, dusk-only projector and baked geometry',()=>{
 const scene=new T.Scene(),rig=createWinterLanterns(scene),g=new T.Group(),h=new T.Group();
 const point=(s,o,y)=>[o,y,-s];
 const a=rig.add({group:g,index:0,point}),b=rig.add({group:h,index:0,point});
 assert.ok(a.isInstancedMesh&&a.frustumCulled&&a.count===1);
 assert.equal(a.geometry,b.geometry);assert.equal(a.material,b.material);
 assert.ok(a.geometry.getAttribute('position').count/3<260);
 assert.ok(a.geometry.getAttribute('ndLanternLens').array.some(n=>n===1));
 assert.equal(rig.add({group:new T.Group(),index:2,point}),null);
 const light=scene.children.find(n=>n.isSpotLight);
 assert.equal(scene.children.filter(n=>n.isSpotLight).length,1);assert.equal(light.castShadow,false);
 const p=new T.Vector3(1,0,-34),chunks=new Map([[0,{group:g}],[1,{group:h}]]);
 h.position.z-=150;
 rig.update({enabled:false,position:p,chunks});assert.equal(rig.diagnostics().lit,false);assert.equal(light.visible,false);
 rig.update({enabled:true,position:p,chunks});assert.equal(rig.diagnostics().projectors,1);assert.equal(rig.diagnostics().station,46.5);
 assert.ok(light.target.position.y<light.position.y-3.5&&light.distance<=13);
 const at=light.position.clone(),distance=light.intensity;
 g.position.x-=40;g.position.z+=80;p.x-=40;p.z+=80;
 rig.update({enabled:true,position:p,chunks});
 assert.ok(light.position.clone().sub(at).distanceTo(new T.Vector3(-40,0,80))<1e-8);
 assert.equal(light.intensity,distance);
 p.set(2000,0,2000);rig.update({enabled:true,position:p,chunks});
 assert.equal(light.visible,false);assert.equal(rig.diagnostics().projectors,0);
 const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <emissivemap_fragment>'};
 a.material.onBeforeCompile(shader);assert.match(shader.fragmentShader,/vNdLanternLens\*ndLanternGlow/);
});
