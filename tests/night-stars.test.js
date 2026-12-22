import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {climateProfile,createSceneLighting,nightStarVisibility} from '../src/scene-lighting.js';
import {resolveTimeOfDay} from '../src/time-of-day.js';
import {DUSK_ROUTE} from '../src/winter-dusk.js';
import {RAIN_ROUTE} from '../src/summer-rain.js';
import {DRY_FOG_KEYS} from '../src/dry-fog.js';

const at=(minutes,season='winter',weather=season)=>resolveTimeOfDay({
 minutes,season,base:climateProfile(weather),day:climateProfile(weather)
}).climate;
test('night sky becomes visible smoothly in clear darkness only',()=>{
 assert.equal(nightStarVisibility(at(720),true),0);
 assert.equal(nightStarVisibility(at(0),true),1);
 assert.equal(nightStarVisibility(at(0),false),0,'Normal route palettes stay unmodified');
 assert.ok(nightStarVisibility(at(0,'summer'),true)>0);
 assert.ok(nightStarVisibility(at(0,'summer'),true)<1,'Short summer nights remain faint');
 assert.equal(nightStarVisibility(at(0),true,true),0,'Snow flag survives the common clock palette');
 assert.equal(nightStarVisibility(at(0,'summer',RAIN_ROUTE),true,true),0);
 assert.equal(nightStarVisibility(at(0,'winter',DRY_FOG_KEYS.winter),true),0);
 assert.equal(nightStarVisibility(climateProfile(DUSK_ROUTE),false),0);
 let previous=0;
 for(let sunY=-.16;sunY>=-.36;sunY-=.002){
   const stars=nightStarVisibility({sunY,clouds:.61},true);
   assert.ok(stars>=previous&&stars-previous<.04,'Twilight has no abrupt jump');
   previous=stars;
 }
});
test('existing sky draw keeps the clear-night uniform on Low while daylight and obscured scenes skip it',()=>{
 for(const mobile of [false,true]){
   const scene=new T.Scene(),lighting=createSceneLighting(scene,mobile);
   const {sky,sun,fog}=lighting,uniform=sky.material.uniforms.starAmount;
   assert.equal(scene.children.filter(n=>n.isMesh).length,1);
   const observers={rover:new T.Vector3(),heading:new T.Vector3(0,0,-1),camera:{position:new T.Vector3(0,8,2)},profile:{key:'low',fog:0}};
   lighting.setQuality(observers.profile);
   const midnight=at(0);
   lighting.setClimate(midnight,true);lighting.update(observers);
   const density=fog.density,intensity=sun.intensity;
   assert.equal(uniform.value,1);
   observers.camera.position.x=100;
   lighting.update(observers);
   assert.equal(sky.position.x,100);assert.equal(uniform.value,1);
   lighting.setClimate(midnight,true,true);lighting.update(observers);
   assert.equal(uniform.value,0);assert.equal(fog.density,density);assert.equal(sun.intensity,intensity);
   lighting.setClimate(at(720),true);assert.equal(uniform.value,0);
   lighting.setSeason('winter');assert.equal(uniform.value,0);
 }
});
