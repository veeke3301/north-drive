/*
 Reproducible handling comparison. Pass a standalone v0.4.1 source directory.
 node scripts/handling-comparison.mjs /path/to/old/src
*/
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as current from '../src/physics.js';
import { VEHICLES, getVehicle } from '../src/vehicles.js';

const baselinePath=process.argv[2];
if(!baselinePath)throw Error('Pass the baseline v0.4.1 src directory');
const baseline=await import(pathToFileURL(resolve(baselinePath,'physics.js')).href);
const step=1/120, floor=5, rad=180/Math.PI;
const profileRoad=surface=>({width:2000,grade:0,slope:0,curve:0,surface,grip:{asphalt:.79,snow:.43,ice:.28}[surface]});
const round=(x,places=2)=>Number(x.toFixed(places));
const angle=s=>Math.atan2(Math.abs(s.vy),Math.abs(s.v))*rad;
const pulse=(steer,handbrake=false)=>[
  {time:1.3,controls:{throttle:.8,steer,brake:0,handbrake}},
  {time:1.2,controls:{throttle:.25,steer:0,brake:0,handbrake:false}}
];
const intentional=[
  {time:.85,controls:{throttle:.40,steer:.82,brake:0,handbrake:true}},
  {time:.65,controls:{throttle:.27,steer:-.5,brake:0,handbrake:false}},
  {time:.5,controls:{throttle:.25,steer:0,brake:0,handbrake:false}}
];
const driftTap=[
  {time:.28,controls:{throttle:.36,steer:.78,brake:0,handbrake:true}},
  {time:.42,controls:{throttle:.48,steer:-.5,brake:0,handbrake:false}},
  {time:1.55,controls:{throttle:.32,steer:0,brake:0,handbrake:false}},
];
const driftMedium=[
  {time:.60,controls:{throttle:.42,steer:.80,brake:0,handbrake:true}},
  {time:.55,controls:{throttle:.30,steer:-.5,brake:0,handbrake:false}},
  {time:1.60,controls:{throttle:.25,steer:0,brake:0,handbrake:false}},
];
const tapered=[
  {time:.72,controls:{throttle:.45,steer:.62,brake:0,handbrake:false}},
  {time:.52,controls:{throttle:.4,steer:-.42,brake:0,handbrake:false}},
  {time:.92,controls:{throttle:.25,steer:0,brake:0,handbrake:false}},
];
function run(physics,id,road,sequence){
 const car=physics.createCar(id);
 Object.assign(car,{s:0,offset:0,v:20,vy:0,omega:0,yaw:0,gear:2,rpm:3300,speed:72,steer:0});
 let peak=0,peakYaw=0,peakSideSpeed=0,minKph=72;
 for(const {time,controls} of sequence){
   for(let i=0;i<Math.round(time/step);i++){
     physics.stepCar(car,controls,step,road);
     const speed=Math.hypot(car.v,car.vy);
     if(speed>=floor)peak=Math.max(peak,angle(car));
     peakYaw=Math.max(peakYaw,Math.abs(car.omega));
     peakSideSpeed=Math.max(peakSideSpeed,Math.abs(car.vy));
     minKph=Math.min(minKph,car.speed);
   }
 }
 return {
   peakSlipDeg:round(peak,1),releaseSlipDeg:round(angle(car),1),
   peakYawRadS:round(peakYaw,3),releaseYawRadS:round(Math.abs(car.omega),3),
   peakSideMps:round(peakSideSpeed),releaseSideMps:round(Math.abs(car.vy)),
   minKph:round(minKph,1),endKph:round(car.speed,1),resultHeadingDeg:round(car.yaw*rad,1),
 };
}
for(const {id} of VEHICLES){
 const label=getVehicle(id).name;
 for(const surface of ['asphalt','snow','ice']){
   const road=profileRoad(surface);
   const one=(scenario,sequence)=>{
     console.log(JSON.stringify({id,label,surface,scenario,baseline:run(baseline,id,road,sequence),current:run(current,id,road,sequence)}));
   };
   one('keyboard',pulse(1));
   one('analog',pulse(.42));
   one('countersteer',tapered);
   one('handbrake+countersteer',intentional);
   one('short drift tap',driftTap);
   one('controlled drift',driftMedium);
 }
}
