import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,resetCar,stepCar} from '../src/physics.js';
import {roadForWetMode} from '../src/wet-road.js';
test('returning to the road immediately reports the recentered surface in each route',()=>{
 for(const [season,rain,s,expected] of [
   ['summer',false,80,'asphalt'],['summer',true,80,'asphalt'],['winter',false,390,'ice'],
 ]){
   const road=roadForWetMode(season,rain),c=createCar('jzx100');
   Object.assign(c,{s,distance:126,time:25,offset:8,yaw:1.6,v:18,surface:season==='summer'?'grass':'snow'});
   resetCar(c,road(s));
   assert.deepEqual([c.vehicleId,c.s,c.distance,c.time,c.surface,c.v],['jzx100',s,126,25,expected,0]);
   stepCar(c,{},1/120,road(c.s));
   assert.equal(c.surface,expected);
 }
 const fallback=createCar();fallback.s=390;resetCar(fallback);
 assert.equal(fallback.surface,'ice','callers using winter default work without a new argument');
});
