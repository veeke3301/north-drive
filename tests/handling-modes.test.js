import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';
import {VEHICLES} from '../src/vehicles.js';
import {DEFAULT_PREFERENCES,normalizePreferences} from '../src/preferences.js';
import {handlingProfile,poweredDriftEntry} from '../src/handling-modes.js';

const h=1/120,rad=180/Math.PI;
const roads=[
 {surface:'asphalt',grip:.86},{surface:'asphalt',grip:.68},{surface:'snow',grip:.43},{surface:'ice',grip:.28},
].map(r=>({width:10,grade:0,slope:0,curve:0,offSurface:'grass',...r}));
const modes=['comfort','realism','drift'];
const start=(id,v)=>({...createCar(id),offset:0,v,gear:2,speed:v*3.6,rpm:2200});
const finite=car=>Object.values(car).every(x=>typeof x!=='number'||Number.isFinite(x));
function drift(id,road,stabilityAssist,handlingMode,v){
 const c=start(id,v);let peakSlip=0,peakOffset=0;
 const beta=()=>Math.atan2(c.vy,Math.max(1,Math.abs(c.v)));
 for(let i=0;i<420;i++){
   const t=i*h,turnTime=v===20?.20:.30;
   const correction=-c.yaw*2.35-c.omega*.65-c.offset*.045-beta()*.35;
   const inp=t<turnTime?{steer:.80,throttle:.67,handbrake:true}:
     {steer:Math.max(-.75,Math.min(.75,correction)),throttle:t<turnTime+.17?.59:.2};
   stepCar(c,{...inp,stabilityAssist,handlingMode},h,road);
   assert.ok(finite(c)&&Math.abs(c.omega)<=2.5);
   peakSlip=Math.max(peakSlip,Math.abs(beta()));peakOffset=Math.max(peakOffset,Math.abs(c.offset));
 }
 return {peakSlipDeg:peakSlip*rad,peakOffset,releaseSlipDeg:Math.abs(beta())*rad,releaseYawDeg:Math.abs(c.yaw)*rad};
}

test('existing settings use Comfort, accept only known modes and preserve independent stability choice',()=>{
 assert.equal(DEFAULT_PREFERENCES.handlingMode,'comfort');
 for(const bad of [null,undefined,'unknown',true,'toString'])assert.equal(normalizePreferences({handlingMode:bad}).handlingMode,'comfort');
 for(const mode of modes){
   const prefs=normalizePreferences({handlingMode:mode,stabilityAssist:false});
   assert.equal(prefs.handlingMode,mode);assert.equal(prefs.stabilityAssist,false);
 }
});

test('Realism responds faster to steering and returns slower, even with yaw help explicitly disabled',()=>{
 for(const {id} of VEHICLES)for(const road of roads){
   const cars=Object.fromEntries(modes.map(mode=>[mode,start(id,14)]));
   const move=steer=>{
     for(let i=0;i<18;i++)for(const mode of modes)
       stepCar(cars[mode],{handlingMode:mode,stabilityAssist:false,steer,throttle:.31},h,road);
   };
   move(.65);
   const startReality=cars.realism.steer,startComfort=cars.comfort.steer;
   assert.ok(startReality>startComfort*1.10);
   assert.ok(Math.abs(cars.realism.yaw-cars.comfort.yaw)>1e-4);
   move(0);
   assert.ok(cars.realism.steer/startReality>cars.comfort.steer/startComfort*1.20);
   assert.deepEqual(cars.drift,cars.comfort);
 }
});

test('Drift leaves ordinary turns and non-powered or slow maneuvers byte-for-byte unchanged',()=>{
 const profile=handlingProfile('drift');
 for(const args of [[0,1,.6,1],[9,0,.7,1],[9,.9,0,1],[9,.9,.8,0],[-8,.9,.8,1],[25,1,.9,1]])
   assert.equal(poweredDriftEntry(profile,...args),0);
 assert.ok(poweredDriftEntry(profile,14,.67,.8,.93)>.8);
 for(const {id} of VEHICLES)for(const road of roads)for(const stabilityAssist of [true,false]){
   const a=start(id,14),b={...a};
   for(let i=0;i<397;i++){
     const opts={throttle:i<175?.8:0,steer:Math.sin(i/23),handbrake:i>195&&i<245,brake:i>245?.35:0,stabilityAssist};
     stepCar(a,{...opts,handlingMode:'comfort'},h,road);
     stepCar(b,{...opts,handlingMode:'drift'},h,road);
     assert.deepEqual(a,b);
   }
 }
});

test('every profile retains its independent stability opt-out',()=>{
 for(const mode of modes)for(const road of roads){
   const setup={...start('e34',14),vy:-3.8,omega:.57,yaw:.34,driftBlend:.15};
   const on={...setup},off={...setup};
   stepCar(on,{handlingMode:mode,steer:-.5,throttle:.5},h,road);
   stepCar(off,{handlingMode:mode,steer:-.5,throttle:.5,stabilityAssist:false},h,road);
   const {yaw:y1,omega:w1,...physical1}=on,{yaw:y2,omega:w2,...physical2}=off;
   assert.deepEqual(physical1,physical2);assert.notEqual(y1,y2);assert.notEqual(w1,w2);
 }
});

test('5 vehicles × 4 surfaces × 2 speeds × independent stability: powered entry helps and remains recoverable',()=>{
 const limits={peakOffset:0,releaseSlipDeg:0,releaseYawDeg:0,addedSlipMin:Infinity,addedSlipMax:0};
 for(const {id} of VEHICLES)for(const road of roads)for(const assist of [true,false])for(const v of [14,20]){
   const results=Object.fromEntries(modes.map(mode=>[mode,drift(id,road,assist,mode,v)]));
   const add=results.drift.peakSlipDeg-results.comfort.peakSlipDeg;
   assert.ok(add>(v===14?.16:.05)&&add<1.6,JSON.stringify({id,grip:road.grip,assist,v,add,results}));
   limits.addedSlipMin=Math.min(limits.addedSlipMin,add);limits.addedSlipMax=Math.max(limits.addedSlipMax,add);
   for(const [mode,result] of Object.entries(results)){
     const note=JSON.stringify({id,grip:road.grip,assist,v,mode,result});
     assert.ok(result.peakOffset<4.3&&result.releaseSlipDeg<2.8&&result.releaseYawDeg<5.2,note);
     for(const key of ['peakOffset','releaseSlipDeg','releaseYawDeg'])limits[key]=Math.max(limits[key],result[key]);
   }
 }
 if(process.env.QA_HANDLING_REPORT==='1')console.log(JSON.stringify({comparisons:80,individualRuns:240,limits}));
});
