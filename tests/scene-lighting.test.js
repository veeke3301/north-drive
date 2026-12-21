import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {asphaltTileValue,climateProfile,createSceneLighting} from '../src/scene-lighting.js';

test('asphalt tile is deterministic, varied, and seamless in both directions',()=>{
 const values=new Set();
 for(const x of [0,.001,.12,.34,.81,.999]){
   for(const y of [.019,.21,.56,.91]){
     const v=asphaltTileValue(x,y);
     values.add(Math.round(v));
     assert.ok(Math.abs(v-asphaltTileValue(x+1,y))<1e-8);
     assert.ok(Math.abs(v-asphaltTileValue(x,y-1))<1e-8);
   }
 }
 assert.ok(values.size>=10);
});

test('lighting follows climate and cloud quality without changing the shadow budget',()=>{
 const scene=new T.Scene(),rig=createSceneLighting(scene,false);
 const camera=new T.PerspectiveCamera(),rover=new T.Vector3(),heading=new T.Vector3(0,0,-1);
 const profile={key:'high',shadows:true,fog:0};
 rig.setQuality(profile);
 rig.update({rover,heading,pocket:0,profile,camera});
 const winter=rig.fog.density;
 assert.ok(rig.sun.castShadow);
 assert.equal(rig.sky.material.uniforms.fineCloud.value,1);
 assert.deepEqual(rig.sun.shadow.mapSize.toArray(),[1024,1024]);
 assert.ok(rig.sun.position.clone().sub(rig.sun.target.position).normalize()
   .distanceTo(rig.sky.material.uniforms.sunDir.value)<1e-9);
 rig.setSeason('summer');
 rig.setQuality({key:'low',shadows:false});
 rig.update({rover,heading,pocket:0,profile:{shadows:false,fog:0},camera});
 assert.equal(rig.fog.density,climateProfile('summer').desktopFog);
 assert.ok(rig.fog.density<winter);
 assert.equal(rig.sky.material.uniforms.fineCloud.value,0);
 assert.equal(rig.sun.castShadow,false);
});

test('world-space shadow snapping survives chunk rebasing',()=>{
 const scene=new T.Scene(),rig=createSceneLighting(scene,false);
 const camera=new T.PerspectiveCamera(),heading=new T.Vector3(0,0,-1);
 const profile={key:'high',shadows:true,fog:0};
 const shift=new T.Vector3(64.2,0,-80);
 const rover=new T.Vector3(82.31,1.3,-123.77);
 rig.update({rover,heading,pocket:0,profile,camera});
 const old=rig.sun.target.position.clone();
 rig.update({rover:rover.clone().sub(shift),heading,pocket:0,profile,camera,originX:shift.x,originZ:shift.z});
 assert.ok(rig.sun.target.position.clone().add(shift).distanceTo(old)<1e-8);
});
