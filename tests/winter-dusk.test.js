import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createWinterLowBeams,duskLightingKey,DUSK_ROUTE,readWinterDusk,writeWinterDusk} from '../src/winter-dusk.js';
import {climateProfile} from '../src/scene-lighting.js';

test('dusk is an optional presentation of winter only; day and summer still use stock climates',()=>{
 assert.equal(duskLightingKey('winter',false),'winter');
 assert.equal(duskLightingKey('summer',true),'summer');
 assert.equal(duskLightingKey('winter',true),DUSK_ROUTE);
 assert.ok(climateProfile(DUSK_ROUTE).ambient<climateProfile('winter').ambient);
 assert.ok(climateProfile(DUSK_ROUTE).desktopFog>climateProfile('winter').desktopFog);
 assert.equal(climateProfile(DUSK_ROUTE).sunDisc,0);
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 assert.equal(readWinterDusk(storage),false);assert.equal(writeWinterDusk(storage,true),true);assert.equal(readWinterDusk(storage),true);
 writeWinterDusk(storage,false);assert.equal(readWinterDusk(storage),false);
 assert.equal(readWinterDusk({getItem(){throw Error('disabled');}}),false);
});
test('dipped beams rotate with the vehicle and keep bounded aim across origin rebases',()=>{
 for(const mobile of [false,true]){
   const scene=new T.Scene(),rig=createWinterLowBeams(scene,mobile),anchor=new T.Vector3(22,.6,19),heading=new T.Vector3(-1,0,0);
   const rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2);
   const lamps=scene.children.filter(n=>n.isSpotLight);
   assert.equal(lamps.length,mobile?1:2);
   assert.ok(lamps.every(x=>!x.visible&&!x.castShadow&&x.decay===2));
   rig.update({enabled:true,anchor,rotation,heading,vehicle:'e34'});
   assert.ok(lamps.every(x=>x.visible&&x.position.x<anchor.x-2&&x.target.position.x<x.position.x-25));
   assert.ok(lamps.every(x=>x.target.position.y<x.position.y&&x.distance<=66));
   const before=lamps.map(x=>x.position.clone());anchor.add(new T.Vector3(10,0,-80));
   rig.update({enabled:true,anchor,rotation,heading});
   for(let i=0;i<lamps.length;i++)assert.deepEqual(lamps[i].position.clone().sub(before[i]).toArray(),[10,0,-80]);
   assert.equal(rig.diagnostics().shadowMaps,0);
   rig.update({enabled:false,anchor,rotation,heading});assert.ok(lamps.every(x=>!x.visible));
 }
});
