import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {DRIVE_HEADLIGHTS,driveHeadlightStrength,nextDriveHeadlights} from '../src/drive-headlights.js';
import {createWinterLowBeams,LOW_BEAM,HIGH_BEAM} from '../src/winter-dusk.js';

test('driving beam defaults to automatic and cycles Auto → Off → Low → High → Auto',()=>{
 const modes=Object.keys(DRIVE_HEADLIGHTS);
 assert.deepEqual(modes,['auto','off','low','high']);
 for(let i=0;i<modes.length;i++)assert.equal(nextDriveHeadlights(modes[i]),modes[(i+1)%modes.length]);
 for(const ordinary of [0,.16,.58,1]){
   assert.equal(driveHeadlightStrength('auto',ordinary),ordinary);
   assert.equal(driveHeadlightStrength('off',ordinary),0);
   assert.equal(driveHeadlightStrength('low',ordinary),1);
   assert.equal(driveHeadlightStrength('high',ordinary),1);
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

test('high beam extends and narrows the existing projectors, with the old low beam restored exactly',()=>{
 for(const mobile of [false,true]){
   const device=mobile?'mobile':'desktop',scene=new T.Scene(),rig=createWinterLowBeams(scene,mobile);
   const spots=scene.children.filter(n=>n.isSpotLight);
   const frame={enabled:true,anchor:new T.Vector3(2,.4,3),rotation:new T.Quaternion(),heading:new T.Vector3(0,0,-1),vehicle:'e34',strength:1};
   const snapshot=()=>spots.map(v=>({p:v.position.toArray(),t:v.target.position.toArray(),color:v.color.getHex(),
     distance:v.distance,angle:v.angle,intensity:v.intensity,penumbra:v.penumbra,decay:v.decay,shadow:v.castShadow}));
   rig.update(frame);
   const previous=snapshot(),low=LOW_BEAM[device],high=HIGH_BEAM[device];
   assert.ok(previous.every(x=>x.distance===low.range&&x.angle===low.angle&&x.intensity===low.intensity));
   rig.update({...frame,high:true});
   const more=snapshot();
   assert.equal(rig.diagnostics().mode,'high');assert.equal(rig.diagnostics().shadowMaps,0);
   assert.ok(high.range>low.range*1.35&&high.angle<low.angle*.8);
   for(let i=0;i<spots.length;i++){
     assert.deepEqual(more[i].p,previous[i].p);
     assert.equal(more[i].color,previous[i].color);assert.equal(more[i].shadow,false);
     assert.equal(more[i].distance,high.range);assert.equal(more[i].angle,high.angle);assert.equal(more[i].intensity,high.intensity);
     const lowTilt=(previous[i].t[1]-previous[i].p[1])/(previous[i].p[2]-previous[i].t[2]);
     const highTilt=(more[i].t[1]-more[i].p[1])/(more[i].p[2]-more[i].t[2]);
     assert.ok(highTilt>lowTilt&&highTilt<.01);assert.equal(more[i].decay,high.decay);assert.equal(previous[i].decay,2);
   }
   rig.update({...frame,enabled:false});
   assert.equal(rig.diagnostics().mode,'low');assert.ok(spots.every(v=>!v.visible));
   rig.update(frame);assert.deepEqual(snapshot(),previous);
   assert.deepEqual(scene.children.filter(n=>n.isSpotLight),spots);
 }
});
