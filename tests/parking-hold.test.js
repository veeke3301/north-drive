import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';
import {roadForSeason} from '../src/season.js';
import {roadForWetMode} from '../src/wet-road.js';
import {VEHICLES} from '../src/vehicles.js';

const h=1/120;
const routeTests=[
 [roadForSeason('winter'),0,0,'snow'],
 [roadForSeason('winter'),309,0,'asphalt'],
 [roadForSeason('winter'),377,0,'ice'],
 [roadForSeason('winter'),0,8,'snow'],
 [roadForSeason('summer'),0,0,'asphalt'],
 [roadForSeason('summer'),1388,8,'grass'],
 [roadForWetMode('summer',true),1388,0,'asphalt'],
];
test('the parking brake holds from true rest on both pitches, in forward or reverse',()=>{
 for(const p of VEHICLES)for(const gear of [1,-1])for(const [sample,s,offset,surface] of routeTests){
   const c={...createCar(p.id),s,offset,gear};
   for(let i=0;i<1200;i++)stepCar(c,{handbrake:true},h,sample(c.s));
   assert.equal(c.surface,surface);
   assert.equal(c.s,s);assert.equal(c.offset,offset);assert.equal(c.distance,0);
   assert.equal(c.speed,0);assert.equal(c.gear,gear);
   const grade=sample(c.s).grade;
   stepCar(c,{},h,sample(c.s));
   assert.ok(c.v*grade<0,p.id+': release applies gravity on the next step');
 }
});
test('parking at a crawl is continuous across the last opposite-signed velocity',()=>{
 const sample=roadForSeason('winter');
 for(const p of VEHICLES)for(const dir of [-1,1]){
   const c={...createCar(p.id),s:0,offset:0,v:dir*.025};
   for(let i=0;i<120;i++)stepCar(c,{handbrake:true},h,sample(c.s));
   assert.ok(c.distance<.002,p.id+': stopped without a sign oscillation');
   assert.equal(c.v,0);assert.equal(c.speed,0);
 }
});
test('simultaneous propulsion is not blocked by static hold in forward or reverse',()=>{
 const flat={width:10,grip:.86,surface:'asphalt',slope:0,curve:0,grade:0};
 for(const p of VEHICLES)for(const gear of [1,-1]){
   const c={...createCar(p.id),s:0,offset:0,gear};
   for(let i=0;i<60;i++)stepCar(c,{handbrake:true},h,flat);
   assert.equal(c.v,0);
   stepCar(c,{handbrake:true,...(gear>0?{throttle:1}:{brake:1})},h,flat);
   assert.ok(c.v*gear>0,p.id+': intended launch moves immediately');
 }
});
test('a rear-contact brake cannot hold on zero grip or excessive incline',()=>{
 for(const p of VEHICLES)for(const grade of [-.20,.20])for(const grip of [0,.28]){
   const flat={width:10,grip,surface:'ice',slope:0,curve:0,grade};
   const c={...createCar(p.id),offset:0};
   for(let i=0;i<120;i++)stepCar(c,{handbrake:true},h,flat);
   assert.ok(c.v*grade<0 && c.distance>.15,p.id+': does not magically stick to ice');
   assert.ok(Number.isFinite(c.speed));
 }
});
test('static hold blends continuously into the rolling and sideways branches',()=>{
 const road=roadForSeason('winter')(0);
 for(const p of VEHICLES)for(const dir of [-1,1]){
   const baseline={...createCar(p.id),offset:0};
   for(const axis of ['v','vy']){
     const values=[-1e-6,1e-6].map(delta=>{
       const c={...baseline,[axis]:dir*((axis==='v'?.25:.12)+delta)};
       stepCar(c,{handbrake:true},h,road);
       return c.v;
     });
     assert.ok(Math.abs(values[0]-values[1])<.000003,p.id+': no capture threshold jump');
   }
 }
});
