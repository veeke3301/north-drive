import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';
import {roadForSeason} from '../src/season.js';
import {VEHICLES} from '../src/vehicles.js';

const h=1/120;
const samples=[['summer',196,'grass'],['winter',165,'snow'],['winter',350,'snow'],['winter',377,'snow']];
const seeded=(p,kmh,s)=>({...createCar(p.id),s,v:kmh/3.6,speed:Math.abs(kmh),gear:kmh<0?-1:Math.abs(kmh)<=65?2:3,rpm:4200});
test('traction changes over wheel tracks, not in one tick at the shoulder HUD threshold',()=>{
 for(const [season,s,offSurface] of samples){
   const road=roadForSeason(season)(s),edge=road.width*.5;
   for(const p of VEHICLES)for(const kmh of [36,64.8,86.4,118.8,-28.8])for(const side of [-1,1]) {
     for(const input of [{throttle:1},{brake:1},{throttle:.4,handbrake:true}]){
       const initial={...seeded(p,kmh,s),yaw:side*.08,steer:side*.22,driftBlend:input.handbrake?.90:0};
       let prev=null;
       for(let j=0;j<=149;j++){
         const c={...initial,offset:side*(edge-1.49+.02*j)};
         stepCar(c,{...input,steer:initial.steer},h,road);
         if(prev){
           assert.ok(Math.abs(c.v-prev.v)/h<.15,p.id+': longitudinal edge jerk');
           assert.ok(Math.abs(c.omega-prev.omega)/h<.11,p.id+': edge yaw snap');
         }
         if(j===0)assert.equal(c.surface,road.surface);
         if(j===149)assert.equal(c.surface,offSurface);
         prev=c;
       }
     }
   }
 }
});
test('split grip is intermediate: tyres fully on the surface keep their respective support',()=>{
 const road=roadForSeason('summer')(196),edge=road.width*.5;
 for(const p of VEHICLES){
   const initial=seeded(p,64.8,196);
   const v=[edge-1.5,edge,edge+1.5].map(offset=>{
     const x={...initial,offset};stepCar(x,{brake:1},h,road);return x.v;
   });
   assert.ok(v[0]<v[1] && v[1]<v[2],p.id+': stopping grip should differ across all three states');
 }
});
