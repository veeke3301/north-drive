import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';
import {roadForSeason,sampleSummerRoad} from '../src/season.js';
import {roadForWetMode,sampleSummerWetRoad} from '../src/wet-road.js';
import {VEHICLES} from '../src/vehicles.js';

const h=1/120,degrees=180/Math.PI;
const dryRoad=roadForWetMode('summer',false),wetRoad=roadForWetMode('summer',true);
const flat=sample=>({...sample(196),slope:0,grade:0,curve:0});
function rolling(p,kph,offset=0){
 const v=kph/3.6;
 const rpms=p.gears.map(r=>v*60*r*p.finalDrive/(2*Math.PI*p.wheelRadius));
 const g=rpms.reduce((j,r,i)=>Math.abs(r-3000)<Math.abs(rpms[j]-3000)?i:j,0);
 return {...createCar(p.id),v,speed:kph,offset,gear:g+1,rpm:rpms[g]};
}
function stop(p,kph,road,offset=0){
 const c=rolling(p,kph,offset);
 for(let i=0;i<1200&&c.v>.03;i++)stepCar(c,{brake:1},h,road);
 assert.ok(c.v<=.03 && c.v>=0,p.id+': measured stop, not the later reverse');
 return c;
}
const slide=c=>Math.abs(Math.atan2(c.vy,Math.max(1,Math.abs(c.v))))*degrees;
function turn(p,kph,road,handbrake=false){
 const c=rolling(p,kph),course={...road,width:40};let peakBeta=0,peakYaw=0;
 for(let i=0;i<270;i++){
   const held=i<90;
   stepCar(c,{steer:held?.46:0,throttle:held?.32:.12,handbrake:held&&handbrake},h,course);
   peakBeta=Math.max(peakBeta,slide(c));peakYaw=Math.max(peakYaw,Math.abs(c.omega)*degrees);
 }
 return {peakBeta,peakYaw,endBeta:slide(c),endYaw:Math.abs(c.omega)*degrees};
}
test('rain selects only the summer sampler, without moving the road or relabeling surfaces',()=>{
 assert.equal(dryRoad,sampleSummerRoad);
 assert.equal(roadForWetMode('summer','false'),sampleSummerRoad);
 assert.equal(wetRoad,sampleSummerWetRoad);
 for(const season of ['winter','bad-key'])for(const rain of [true,false]){
   assert.equal(roadForWetMode(season,rain),roadForSeason(season));
 }
 for(const s of [-80,0,165,196,350,380,1e9]){
   const {grip:d,...a}=dryRoad(s),{grip:w,...b}=wetRoad(s);
   assert.deepEqual(a,b);assert.ok(w<d&&w>.6);assert.equal(a.offGrip,.44);
 }
});
test('all five brake a little farther at 60 and 100 km/h; grass remains the same',()=>{
 const dry=flat(dryRoad),wet=flat(wetRoad);
 for(const p of VEHICLES)for(const kph of [60,100]){
   const a=stop(p,kph,dry),b=stop(p,kph,wet);
   const ratio=b.distance/a.distance;
   assert.ok(ratio>1.035&&ratio<1.17,p.id+': controlled wet braking ratio '+ratio);
   assert.equal(b.surface,'asphalt');
   const ag=stop(p,kph,dry,8),bg=stop(p,kph,wet,8);
   assert.equal(bg.surface,'grass');
   assert.ok(Math.abs(ag.distance-bg.distance)<1e-8 && bg.distance>b.distance,p.id+': no new grass preset');
 }
});
test('lower wet steering authority is deterministic and settles normally after release',()=>{
 const dry=flat(dryRoad),wet=flat(wetRoad);
 for(const p of VEHICLES)for(const kph of [60,100]){
   const a=turn(p,kph,dry),b=turn(p,kph,wet);
   assert.deepEqual(turn(p,kph,wet),b);
   assert.ok(b.peakYaw>.65*a.peakYaw&&b.peakYaw<.90*a.peakYaw,p.id+': lower wet authority, not a spin');
   assert.ok(b.peakBeta<3&&b.endBeta<.20&&b.endYaw<.20,p.id+': wet release is stable');
   if(kph===60){
     const u=turn(p,kph,wet,true);
     assert.ok(u.peakBeta>4*b.peakBeta,p.id+': intentional handbrake slip still possible');
   }
 }
});
test('rain still blends contact between paved road and grass shoulder',()=>{
 const road=flat(wetRoad),edge=road.width*.5;
 for(const p of VEHICLES){
   const initial={...rolling(p,65),yaw:.08,steer:.22};
   let previous=null;
   for(let j=0;j<=149;j++){
     const x={...initial,offset:edge-1.49+.02*j};
     stepCar(x,{brake:1,steer:.22},h,road);
     if(previous){
       assert.ok(Math.abs(x.v-previous.v)/h<.13,p.id+': no longitudinal snap');
       assert.ok(Math.abs(x.omega-previous.omega)/h<.10,p.id+': no shoulder yaw snap');
     }
     if(j===0)assert.equal(x.surface,'asphalt');
     if(j===149)assert.equal(x.surface,'grass');
     previous=x;
   }
 }
});
