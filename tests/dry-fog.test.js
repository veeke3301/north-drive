import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {DRY_FOG_KEYS,dryFogAvailable,dryFogLightingKey} from '../src/dry-fog.js';
import {climateProfile,createSceneLighting} from '../src/scene-lighting.js';
import {DEFAULT_PREFERENCES,normalizePreferences,qualityProfile} from '../src/preferences.js';
import {resolveTimeOfDay} from '../src/time-of-day.js';
import {DUSK_ROUTE} from '../src/winter-dusk.js';
import {RAIN_ROUTE} from '../src/summer-rain.js';
import {SNOW_ROUTE} from '../src/winter-snow.js';

test('dry fog is opt-in and does not replace existing preset routes',()=>{
 assert.equal(DEFAULT_PREFERENCES.dryFog,false);
 assert.equal(normalizePreferences({dryFog:'true'}).dryFog,false);
 assert.equal(normalizePreferences({dryFog:true}).dryFog,true);
 for(const route of [DUSK_ROUTE,SNOW_ROUTE,RAIN_ROUTE,'garbage',null]){
   assert.equal(dryFogAvailable(route),false);assert.equal(dryFogLightingKey(route,true),route);
 }
 for(const route of ['winter','summer']){
   assert.equal(dryFogAvailable(route),true);assert.equal(dryFogLightingKey(route,false),route);
   assert.equal(dryFogLightingKey(route,true),DRY_FOG_KEYS[route]);
 }
});

test('FogExp2 leaves the near road legible, with a much softer distant horizon on every tier',()=>{
 for(const season of ['winter','summer'])for(const tier of ['low','balanced','high'])for(const mobile of [false,true]){
   const scene=new T.Scene(),lighting=createSceneLighting(scene,mobile),profile=qualityProfile(tier,mobile),origin=new T.Vector3(),z=new T.Vector3(0,0,-1);
   const stock=climateProfile(season),haze=climateProfile(DRY_FOG_KEYS[season]);
   assert.equal(haze.dryFog,true);assert.equal(stock.dryFog,undefined);
   assert.equal(haze.sunY,stock.sunY);assert.ok(haze.energy<stock.energy);
   const draw=()=>lighting.update({rover:origin,heading:z,pocket:.25,profile,camera:{position:origin}});
   lighting.setClimate(stock);draw();const normal=lighting.fog.density,children=scene.children.length;
   lighting.setClimate(haze);draw();const d=lighting.fog.density;
   assert.equal(scene.children.length,children,'no extra weather meshes or lights');
   assert.ok(d>normal*1.6);
   const visibility=meters=>Math.exp(-((meters*d)**2));
   assert.ok(visibility(10)>.93);assert.ok(visibility(35)>.43&&visibility(35)<.61);assert.ok(visibility(85)<.05);
 }
});

test('manual/automatic clock resolving keeps fog through dawn/night without default summer headlights',()=>{
 for(const season of ['winter','summer']){
   const base=climateProfile(DRY_FOG_KEYS[season]),clock=minutes=>resolveTimeOfDay({minutes,base,day:base,season});
   assert.equal(clock(null).climate,base);assert.equal(clock(null).beam,0);
   assert.equal(clock(720).beam,0);assert.ok(clock(0).beam>.8);
   for(const time of [0,240,480,720,960,1200,1439]){
     assert.equal(clock(time).climate.dryFog,true);
     assert.ok(clock(time).climate.desktopFog>=base.desktopFog);
   }
 }
});
