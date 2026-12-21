import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';

const dt=1/120;
const surfaces=[['asphalt',.79,.829],['snow',.43,1.250],['ice',.28,.837]];
const road=(surface,grip)=>({width:200,surface,grip,slope:0,curve:0,grade:0});
const started=(id='e34',v=20)=>Object.assign(createCar(id),{v,gear:2,offset:0,rpm:3300});
const beta=c=>Math.abs(Math.atan2(c.vy,Math.max(1,Math.abs(c.v))));
function turn(c,r,input,steps){
 let slip=0,yawRate=0;
 for(let i=0;i<steps;i++){
   stepCar(c,input,dt,r);
   slip=Math.max(slip,beta(c));
   yawRate=Math.max(yawRate,Math.abs(c.omega));
 }
 return {slip,yawRate,yaw:c.yaw,v:c.v,offset:c.offset,displaySlip:c.slip};
}

test('normal digital turns stay controlled on asphalt, snow, and ice without killing steering',()=>{
 const yaws=[];
 for(const [surface,grip,oldSlip] of surfaces){
   const r=road(surface,grip), c=started();
   const left=turn(c,r,{steer:1,throttle:.8},156);
   const other=turn(started(),r,{steer:-1,throttle:.8},156);
   // Published 0.4.1 E34 peak slip at 72 km/h under the same inputs.
   assert.ok(left.slip<oldSlip*.23 && left.slip<.145,`${surface}: peak sideslip ${left.slip}`);
   assert.ok(left.yawRate<.45,`${surface}: peak yaw rate ${left.yawRate}`);
   assert.ok(left.yaw>.095 && left.offset>.31,`${surface}: still produces a true turn`);
   assert.ok(Math.abs(left.yaw+other.yaw)<1e-10 && Math.abs(left.offset+other.offset)<1e-10);
   yaws.push(left.yaw);
   turn(c,r,{steer:0,throttle:.25},144);
   assert.ok(beta(c)<.065 && Math.abs(c.omega)<.085,`${surface}: resolves after releasing steering`);
 }
 assert.ok(yaws[0]>yaws[1] && yaws[1]>yaws[2],'dry pavement gives more authority than snow or ice');
});

test('fractional mobile steering remains proportional and the three drivetrain types remain distinct',()=>{
 for(const [surface,grip] of surfaces){
   const r=road(surface,grip);
   const full=turn(started(),r,{steer:1,throttle:.8},156);
   const fine=turn(started(),r,{steer:.42,throttle:.8},156);
   assert.ok(fine.yaw>full.yaw*.25 && fine.yaw<full.yaw*.74);
   assert.ok(fine.slip<full.slip*.75);
 }
 const r=road('snow',.43);
 const fwd=turn(started('priora'),r,{steer:.78,throttle:.8},156);
 const rwd=turn(started('e34'),r,{steer:.78,throttle:.8},156);
 const awd=turn(started('f90'),r,{steer:.78,throttle:.8},156);
 assert.ok(awd.v>rwd.v+1.4 && awd.v>fwd.v+1.4);
 assert.ok(rwd.yawRate>fwd.yawRate*1.10 && rwd.yawRate>awd.yawRate*1.20);
});

test('handbrake still induces a deliberate slide, then countersteering recovers gradually',()=>{
 for(const [surface,grip] of surfaces){
   const r=road(surface,grip), c=started();
   const normal=turn(started(),r,{steer:.78,throttle:.65},72);
   const drift=turn(c,r,{steer:.78,throttle:.65,handbrake:true},72);
   assert.ok(drift.slip>normal.slip*2 && drift.yawRate>normal.yawRate*2,
     `${surface}: a purposeful handbrake slide must remain possible`);
   assert.ok(drift.v<normal.v,'handbrake sheds speed');
   const previous=c.yaw;
   stepCar(c,{steer:-.65,throttle:.09},dt,r);
   assert.ok(Math.abs(c.yaw-previous)<.03,'no instant snap when the handbrake is released');
   for(let i=1;i<240;i++)stepCar(c,{steer:i<37?-.65:0,throttle:.09},dt,r);
   assert.ok(beta(c)<.095 && Math.abs(c.omega)<.10,`${surface}: regained control after countersteer`);
   assert.ok(c.v>drift.v*.68,`${surface}: recovery did not require stopping`);
 }
});

test('ordinary braking and reversing still work, and zero available grip is finite',()=>{
 const r=road('asphalt',.79);
 const c=started();
 turn(c,r,{brake:1},240);
 assert.ok(c.v<9 && c.gear!==-1,'slowing forward travel does not immediately reverse');
 const reversible=createCar();
 turn(reversible,r,{brake:1},150);
 assert.equal(reversible.gear,-1);
 assert.ok(reversible.v<0);
 const noGrip=started();
 turn(noGrip,road('ice',0),{steer:.4,throttle:.7},180);
 assert.ok(Number.isFinite(noGrip.vy) && Number.isFinite(noGrip.omega) && Number.isFinite(noGrip.speed));
});
