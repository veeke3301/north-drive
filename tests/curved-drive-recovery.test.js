import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';
import {VEHICLES} from '../src/vehicles.js';
import {sampleRoad} from '../src/road.js';
import {roadForWetMode} from '../src/wet-road.js';

const h=1/120,degrees=180/Math.PI;
const clip=(x,l=-1,u=1)=>Math.min(u,Math.max(l,x));
const slip=c=>Math.atan2(c.vy,Math.max(1,c.v));
const cartKph=c=>c.v*3.6;
const surfaces=[
 ['snow',sampleRoad,48,'snow'],
 ['ice',sampleRoad,443,'ice'],
 ['dry',roadForWetMode('summer',false),223,'asphalt'],
 ['wet',roadForWetMode('summer',true),223,'asphalt'],
];

function start(p,kph,s){
 const v=kph/3.6;
 const rpms=p.gears.map(r=>v*60*r*p.finalDrive/(2*Math.PI*p.wheelRadius));
 const g=rpms.reduce((j,r,i)=>Math.abs(r-3100)<Math.abs(rpms[j]-3100)?i:j,0);
 return Object.assign(createCar(p.id),{s,v,speed:kph,offset:0,gear:g+1,rpm:rpms[g]});
}
function follow(p,c,road){
 const v=Math.max(7,c.v),wheelbase=p.frontAxle+p.rearAxle;
 const range=Math.min(.58*p.steerScale/(1+.043*v),Math.atan(wheelbase*9.81*road.grip*1.30/Math.max(14,v*v)));
 const wanted=road.curve-2.2*(c.yaw+slip(c))/v-2.8*c.offset/(v*v);
 return clip(Math.atan(wheelbase*wanted)/range);
}
function maneuver(p,kph,sample,s,transmission,handbrake){
 const c=start(p,kph,s),pre=72,turn=42,exit=288;
 const sign=Math.sign(sample(s).curve),seen=new Set();
 let peak=0,shoulder=0,smallCurve=Infinity,counter=false,release=0,firstSecond=0;
 for(let i=0;i<pre+turn+exit;i++){
   const road=sample(c.s),t=(i-pre-turn)*h,guide=follow(p,c,road);
   seen.add(road.surface);
   smallCurve=Math.min(smallCurve,road.curve*sign);
   let steer=guide,throttle=clip((kph-c.speed)*.06+.15,0,.4);
   const held=i>=pre&&i<pre+turn;
   if(held){steer=clip(guide+sign*.33);throttle=.23;}
   if(i>=pre+turn){
     // No teleports/resets; use a brief countersteer and progressive throttle.
     if(t<.75&&handbrake&&Math.abs(slip(c))>.047)steer=clip(.84*guide+1.6*slip(c));
     if(steer*sign<-.12)counter=true;
     throttle=t<.60?.26:t<1.10?.56:.78;
   }
   stepCar(c,{steer,throttle,handbrake:handbrake&&held,transmission},h,road);
   if(i>=pre)peak=Math.max(peak,Math.abs(slip(c))*degrees);
   shoulder=Math.max(shoulder,c.shoulderLoad);
   if(i===pre+turn-1)release=cartKph(c);
   if(i===pre+turn+119)firstSecond=cartKph(c);
 }
 return {peak,shoulder,smallCurve,counter,release,firstSecond,finish:cartKph(c),
    endSlip:Math.abs(slip(c))*degrees,blend:c.driftBlend,surfaces:[...seen],distance:c.s-s};
}

test('curved live routes: brief deliberate handbrake turn recovers and accelerates without leaving the lane',()=>{
 for(const [weather,road,s,expected] of surfaces)
   for(const p of VEHICLES)for(const mode of ['auto','manual'])for(const kph of [39,50,59]){
     const key=[weather,p.id,p.drive,mode,kph].join(' ');
     const normal=maneuver(p,kph,road,s,mode,false),drift=maneuver(p,kph,road,s,mode,true);
     assert.deepEqual(normal.surfaces,[expected],key+' normal turn stays on the intended surface');
     assert.deepEqual(drift.surfaces,[expected],key+' handbrake turn stays on the intended surface');
     assert.ok(Math.min(normal.smallCurve,drift.smallCurve)>.0002,key+' actually turns throughout');
     assert.equal(normal.shoulder,0,key+' normal keeps all tires on the road');
     assert.equal(drift.shoulder,0,key+' drift recovery keeps all tires on the road');
     assert.ok(normal.peak<2.35,key+' ordinary steering must not turn into a drift');
     assert.ok(drift.peak>1.19*normal.peak&&drift.counter,key+' handbrake gives slip and actionable countersteer');
     assert.ok(drift.endSlip<2.65&&drift.blend<1e-8,key+' release restores normal grip');
     assert.ok(drift.finish>drift.release+2.7&&drift.finish>drift.firstSecond+3.4&&drift.distance>33,
       key+' throttle must regain forward speed only after the actual release');
   }
});
