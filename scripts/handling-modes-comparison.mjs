/*
   Verify the exact Comfort trajectory against an unmodified 0.6.35 source:
   node scripts/handling-modes-comparison.mjs /path/to/0.6.35/src
*/
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as actual from '../src/physics.js';
import {VEHICLES} from '../src/vehicles.js';
import {sampleRoad,seeded} from '../src/road.js';
import {roadForWetMode} from '../src/wet-road.js';
const source=process.argv[2];if(!source)throw Error('Pass the unmodified North Drive 0.6.35 src directory');
const old=await import(pathToFileURL(resolve(source,'physics.js')).href);
const step=1/120,dry=roadForWetMode('summer',false),wet=roadForWetMode('summer',true),hills=sampleRoad;
const surfaces=[['dry',dry],['wet',wet],['winter',hills],['ice',s=>({...hills(s),grip:.28,surface:'ice'})]];
const setups=[
 {s:0,offset:1.55,v:0,gear:1},
 {s:130,offset:0,v:13,vy:-2,omega:.36,yaw:.15,gear:2,speed:47},
 {s:360,offset:2.9,v:27,vy:.6,omega:-.22,yaw:.24,gear:3,speed:97},
 {s:385,offset:3.9,v:-7,vy:.6,omega:.16,yaw:-.31,gear:-1,speed:25},
];
let steps=0;
for(const {id} of VEHICLES)for(const [surface,road] of surfaces)for(const start of setups)for(const stabilityAssist of [true,false]){
 const base={...old.createCar(id),...start},absent={...actual.createCar(id),...start},comfort={...absent};
 const rand=seeded(28194+start.s);
 for(let i=0;i<720;i++){
   const j=i%120,wave=Math.sin(i/23);
   const input={throttle:j<91?rand():0,brake:j>=91?rand():0,steer:wave,handbrake:i%381<49,
     steeringSensitivity:.81+(i%85)/130,stabilityAssist,...(i%360<120?{transmission:'manual',shift:i%62===0?1:0}:{})};
   const stamp=road(base.s);
   old.stepCar(base,input,step,stamp);actual.stepCar(absent,input,step,stamp);
   actual.stepCar(comfort,{...input,handlingMode:'comfort'},step,stamp);
   assert.deepEqual(absent,base,id+' '+surface+' baseline step '+i);
   assert.deepEqual(comfort,base,id+' '+surface+' explicit Comfort step '+i);steps++;
 }
}
console.log(JSON.stringify({scenarios:VEHICLES.length*surfaces.length*setups.length*2,steps,defaultMatched:steps,comfortMatched:steps}));
