import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';
import {VEHICLES} from '../src/vehicles.js';
import {DEFAULT_PREFERENCES,normalizePreferences} from '../src/preferences.js';
import {yawStabilityCorrection} from '../src/stability-assist.js';

const h=1/120,rad=180/Math.PI;
const roads=[
 {surface:'asphalt',grip:.86},{surface:'asphalt',grip:.68},{surface:'snow',grip:.43},{surface:'ice',grip:.28},
].map(r=>({width:10,grade:0,slope:0,curve:0,offSurface:'grass',...r}));
const clamp=(v,n)=>Math.max(-n,Math.min(n,v));
const start=(id,v)=>({...createCar(id),offset:0,v,gear:2,speed:v*3.6,rpm:2200});
const finite=car=>Object.values(car).every(x=>typeof x!=='number'||Number.isFinite(x));
function drift(id,road,stabilityAssist,v=14){
 const c=start(id,v);let peakSlip=0,peakOffset=0;
 const beta=()=>Math.atan2(c.vy,Math.max(1,Math.abs(c.v)));
 for(let i=0;i<420;i++){
   const t=i*h,inp=t<.30?{steer:.80,throttle:.36,handbrake:true}:t<.62?
      {steer:-.56,throttle:.29}:
      {steer:clamp(-c.yaw*1.5-c.omega*.45-c.offset*.048-beta()*.25,.66),throttle:.20};
   stepCar(c,{...inp,stabilityAssist},h,road);
   assert.ok(finite(c)&&Math.abs(c.omega)<=2.5);
   peakSlip=Math.max(peakSlip,Math.abs(beta()));peakOffset=Math.max(peakOffset,Math.abs(c.offset));
 }
 return {peakSlipDeg:peakSlip*rad,peakOffset,endSlipDeg:Math.abs(beta())*rad,endHeadingDeg:Math.abs(c.yaw)*rad};
}

test('existing settings and malformed values default to enabled; only explicit false opts out',()=>{
 assert.equal(DEFAULT_PREFERENCES.stabilityAssist,true);
 for(const value of [undefined,null,0,'false',true])assert.equal(normalizePreferences({stabilityAssist:value}).stabilityAssist,true);
 assert.equal(normalizePreferences({stabilityAssist:false}).stabilityAssist,false);
 for(const road of roads){
   const initial=start('e34',14),a={...initial},b={...initial};
   for(let i=0;i<264;i++){
     const inp={steer:Math.sin(i/23),handbrake:i<45,throttle:.7};
     stepCar(a,inp,h,road);stepCar(b,{...inp,stabilityAssist:true},h,road);
     assert.deepEqual(a,b);
   }
 }
});

test('one opt-out step removes only yaw correction, preserving tire forces and road motion',()=>{
 for(const road of roads){
   const base={...start('e34',14),vy:-3.8,omega:.57,yaw:.34,driftBlend:.15};
   const enabled={...base},disabled={...base};
   stepCar(enabled,{steer:-.50,throttle:.42},h,road);
   stepCar(disabled,{steer:-.50,throttle:.42,stabilityAssist:false},h,road);
   const {yaw:y1,omega:w1,...physical1}=enabled,{yaw:y2,omega:w2,...physical2}=disabled;
   assert.deepEqual(physical1,physical2);assert.notEqual(y1,y2);assert.notEqual(w1,w2);
 }
 const correction=yawStabilityCorrection({steer:0,vy:1,v:14,omega:.7,driftBlend:0},.2,.43,14,1,2.7,1700,1800,2200);
 const max=.37*(1700+1800);assert.ok(Math.abs(correction)<=max);
});

test('in a recoverable 50 km/h drift all five models retain control across all four surfaces',()=>{
 for(const {id} of VEHICLES)for(const road of roads){
   const assisted=drift(id,road,true),raw=drift(id,road,false);
   const note=JSON.stringify({id,grip:road.grip,assisted,raw});
   assert.ok(raw.peakSlipDeg>assisted.peakSlipDeg+.35,note);
   assert.ok(raw.peakOffset<3.30&&raw.endSlipDeg<1.6&&raw.endHeadingDeg<4.4,note);
 }
});

test('straight braking, reversing and parking remain identical; a fast poor drift stays bounded without assists',()=>{
 for(const {id} of VEHICLES)for(const road of roads){
   const a=start(id,14),b={...a};
   for(let i=0;i<740;i++){
     const input=i<230?{brake:1}:i<640?{throttle:.67}:{handbrake:true};
     stepCar(a,input,h,road);stepCar(b,{...input,stabilityAssist:false},h,road);
     // At exactly zero slip and steering, the original correction is zero.
     assert.deepEqual(a,b);
   }
   const fast=drift(id,road,false,20);
   assert.ok(fast.endSlipDeg<10&&fast.peakOffset<11.5);
 }
});
