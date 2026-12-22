import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {DRIVE_HEADLIGHTS,driveHeadlightStrength,nextDriveHeadlights} from '../src/drive-headlights.js';
import {createWinterLowBeams,LOW_BEAM} from '../src/winter-dusk.js';

test('driving beam defaults to automatic and cycles Auto → Off → Low → Auto',()=>{
 const modes=Object.keys(DRIVE_HEADLIGHTS);
 assert.deepEqual(modes,['auto','off','low']);
 for(let i=0;i<modes.length;i++)assert.equal(nextDriveHeadlights(modes[i]),modes[(i+1)%modes.length]);
 for(const ordinary of [0,.16,.58,1]){
   assert.equal(driveHeadlightStrength('auto',ordinary),ordinary);
   assert.equal(driveHeadlightStrength('off',ordinary),0);
   assert.equal(driveHeadlightStrength('low',ordinary),1);
   assert.equal(driveHeadlightStrength(undefined,ordinary),ordinary);
   assert.equal(driveHeadlightStrength('__proto__',ordinary),ordinary);
 }
 assert.equal(driveHeadlightStrength('auto',NaN),0);
});
test('manual headlamps reuse the existing shadow-free road spots on desktop and mobile',()=>{
 for(const mobile of [false,true]){
   const scene=new T.Scene(),rig=createWinterLowBeams(scene,mobile);
   const spots=scene.children.filter(n=>n.isSpotLight);
   assert.equal(spots.length,mobile?1:2);
   const base={anchor:new T.Vector3(),rotation:new T.Quaternion(),heading:new T.Vector3(0,0,-1),vehicle:'w212'};
   for(const [mode,auto,active,intensity] of [['auto',1,true,1],['off',1,false,0],['low',0,true,1],['auto',.5,true,.5]]){
     const strength=driveHeadlightStrength(mode,auto);
     rig.update({...base,enabled:strength>.02,strength});
     assert.equal(rig.diagnostics().active,active);
     for(const spot of spots){
       assert.equal(spot.visible,active);assert.equal(spot.castShadow,false);
       if(active)assert.equal(spot.intensity,LOW_BEAM[mobile?'mobile':'desktop'].intensity*intensity);
     }
     assert.deepEqual(scene.children.filter(n=>n.isSpotLight),spots);
   }
 }
});
