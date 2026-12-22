import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {climateProfile,createSceneLighting} from '../src/scene-lighting.js';
import {createWinterLowBeams,DUSK_ROUTE,LOW_BEAM} from '../src/winter-dusk.js';
import {RAIN_ROUTE} from '../src/summer-rain.js';
import {bindTimeOfDay} from '../src/time-of-day-control.js';
import {MANUAL_PROBE_LIMIT,normalizeMinutes,proposedMinutes,readMinutes,reflectionMinute,resolveTimeOfDay,wallClockLabel,writeMinutes} from '../src/time-of-day.js';
const at=(minutes,route='winter')=>resolveTimeOfDay({
 minutes,season:route==='summer'||route===RAIN_ROUTE?'summer':'winter',
 base:climateProfile(route),day:climateProfile(route===DUSK_ROUTE?'winter':route),defaultBeam:route===DUSK_ROUTE,
});

test('clock leaves every unset route climate untouched and keeps weather under manual light',()=>{
 for(const route of ['winter',DUSK_ROUTE,'summer',RAIN_ROUTE]){
   const auto=at(null,route);
   assert.equal(auto.climate,climateProfile(route));assert.equal(auto.beam,route===DUSK_ROUTE?1:0);
   assert.equal(auto.minutes,null);
 }
 const wet=at(720,RAIN_ROUTE),sun=at(720,'summer'),winter=at(720,DUSK_ROUTE);
 assert.equal(wet.climate.sunDisc,0,'cloud cover still hides the sun');
 assert.ok(wet.climate.desktopFog>sun.climate.desktopFog);
 assert.ok(winter.sunHeight>.2&&winter.beam===0,'dusk route may use true daylight only when overridden');
});

test('manual time continuously moves light and applies dusk-to-night beam levels',()=>{
 const night=at(1380,'summer'),early=at(262,'summer'),day=at(780,'summer');
 assert.ok(night.sunHeight<early.sunHeight&&early.sunHeight<day.sunHeight);
 assert.ok(day.climate.ambient>early.climate.ambient&&early.climate.ambient>night.climate.ambient);
 assert.ok(night.beam>.8&&early.beam>0&&early.beam<.85&&day.beam===0);
 assert.ok(day.climate.energy>early.climate.energy&&early.climate.energy>=night.climate.energy);
 assert.equal(night.climate.energy,0);
 assert.ok(Math.abs(at(1439).sunHeight-at(0).sunHeight)<.006,'midnight wraps smoothly');
 for(const min of [0,342,570,900,1380,1439]){
   const c=at(min,'summer').climate;
   assert.ok(Math.abs(Math.hypot(c.sunX,c.sunY,c.sunZ)-1)<1e-10);
 }
});
test('sky/fog uniforms and real spot intensity track manual profile only',()=>{
 const scene=new T.Scene(),lighting=createSceneLighting(scene,false),a=new T.Vector3(),v=new T.Vector3(0,0,-1);
 const night=at(1380),day=at(720);
 lighting.setQuality({shadows:true,key:'high'});
 lighting.setClimate(night.climate,true);lighting.update({rover:a,heading:v,pocket:0,profile:{shadows:true},camera:{position:a}});
 assert.equal(lighting.sun.castShadow,false);assert.equal(lighting.sun.intensity,0);
 assert.equal(lighting.fog.density,night.climate.desktopFog);
 lighting.setClimate(day.climate,true);lighting.update({rover:a,heading:v,pocket:0,profile:{shadows:true},camera:{position:a}});
 assert.equal(lighting.sun.castShadow,true);assert.ok(lighting.sun.intensity>0);
 const rig=createWinterLowBeams(scene,false),lamps=scene.children.filter(n=>n.isSpotLight);
 rig.update({enabled:true,strength:.4,anchor:a,heading:v,rotation:new T.Quaternion(),vehicle:'e34'});
 assert.ok(lamps.every(v=>v.visible&&v.intensity===LOW_BEAM.desktop.intensity*.4));
});
test('slider storage and settle control distinguishes preview from committed reflection buckets',()=>{
 class El extends EventTarget{
   setAttribute(k,v){this[k]=v;}
   get valueAsNumber(){return Number(this.value);}
 }
 const storage=new Map(),api={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const input={checkbox:new El(),slider:new El(),label:new El(),range:new El()},changes=[];
 const c=bindTimeOfDay({...input,storage:()=>api,route:()=>DUSK_ROUTE,onChange:(m,opt)=>changes.push([m,opt.commit])});
 assert.equal(c.minutes(),null);assert.equal(input.range.hidden,true);
 input.checkbox.checked=true;input.checkbox.dispatchEvent(new Event('change'));
 assert.deepEqual(changes,[[proposedMinutes(DUSK_ROUTE),true]]);
 for(const m of [365,381,420]){input.slider.value=String(m);input.slider.dispatchEvent(new Event('input'));}
 assert.deepEqual(changes.slice(1),[[365,false],[381,false],[420,false]]);
 assert.equal(readMinutes(api),proposedMinutes(DUSK_ROUTE));
 input.slider.dispatchEvent(new Event('change'));
 assert.deepEqual(changes.at(-1),[420,true]);assert.equal(readMinutes(api),420);
 assert.equal(input.slider['aria-valuetext'],'07:00');
 c.reset();assert.equal(readMinutes(api),null);assert.equal(input.range.hidden,true);
 assert.equal(wallClockLabel(0),'00:00');assert.equal(wallClockLabel(1439),'23:59');
 assert.equal(normalizeMinutes(1440),1439);assert.equal(normalizeMinutes('0'),null);
 assert.equal(writeMinutes(api,0),true);assert.equal(readMinutes(api),0);
 assert.equal(reflectionMinute(1439),0);assert.equal(reflectionMinute(420),480);
 assert.equal(MANUAL_PROBE_LIMIT,2);
});
