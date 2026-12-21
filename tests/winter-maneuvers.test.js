import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';
import {sampleRoad} from '../src/road.js';
import {VEHICLES} from '../src/vehicles.js';

const step=1/120, turnSteps=90, recoverySteps=180, deg=180/Math.PI;
const entryKph=[30,55,80,110];

// Start in a settled road gear rather than feeding 110 km/h into first gear.
// No braking, steering, yaw or lateral velocity is seeded.
function rollingStart(p,kph,s=0){
  const v=kph/3.6;
  const wheelRpm=v*60/(2*Math.PI*p.wheelRadius);
  const roadRpm=p.gears.map(r=>wheelRpm*r*p.finalDrive);
  const i=roadRpm.reduce((best,n,j)=>Math.abs(n-3000)<Math.abs(roadRpm[best]-3000)?j:best,0);
  return Object.assign(createCar(p.id),{v,speed:kph,s,offset:0,gear:i+1,rpm:roadRpm[i]});
}

// Distinguish travel heading relative to the chassis from steering angle and
// from heading relative to a curved road. Peak includes the transient after
// release, rather than only sampling the moment the handbrake is released.
function maneuver(p,kph,steer,throttle,handbrake,roadAt,startS=0){
  const c=rollingStart(p,kph,startS), surfaces=new Set();
  let peak=0,endSlip=0,peakYaw=0,settledAfter=0,largestRoadFraction=0;
  for(let i=0;i<turnSteps+recoverySteps;i++){
    const road=roadAt(c.s);
    surfaces.add(road.surface);
    stepCar(c,i<turnSteps?{steer,throttle,handbrake}:{steer:0,throttle:.25},step,road);
    endSlip=Math.abs(Math.atan2(c.vy,Math.abs(c.v)))*deg;
    const yawRate=Math.abs(c.omega)*deg;
    peak=Math.max(peak,endSlip);
    peakYaw=Math.max(peakYaw,yawRate);
    largestRoadFraction=Math.max(largestRoadFraction,Math.abs(c.offset)/(road.width/2));
    if(i>=turnSteps && (endSlip>1.5 || yawRate>4)) settledAfter=(i-turnSteps+1)*step;
  }
  return {peak,endSlip,settledAfter,peakYaw,surfaces,largestRoadFraction};
}

test('winter steering sweep: five cars recover from normal turns; a pulled handbrake still rotates the car',()=>{
  for(const [surface,grip] of [['snow',.45],['ice',.28]]){
    const road=()=>({width:200,surface,grip,slope:0,curve:0,grade:0});
    for(const p of VEHICLES) for(const v of entryKph) for(const t of [.4,1]) for(const u of [.5,1]){
      const normal=maneuver(p,v,u,t,false,road);
      const hand=maneuver(p,v,u,t,true,road);
      const key=p.id+' '+v+' km/h '+surface+' gas '+t+' steer '+u;
      assert.ok(normal.peak<(u===1?7:3.5),key+': ordinary turn became a drift');
      assert.ok(normal.endSlip<1 && normal.settledAfter<1.3,key+': failed to settle after release');
      assert.ok(normal.peakYaw>1,key+': normal steering stopped responding');
      assert.ok(hand.peak>2.6*normal.peak && hand.peakYaw>1.45*normal.peakYaw,key+': deliberate slide lost');
      assert.ok(hand.largestRoadFraction<.25 && normal.largestRoadFraction<.25,key+': test reached a map boundary');
    }
  }
});

test('winter route: a gentle steering pulse across the first ice transition stays composed',()=>{
  for(const p of VEHICLES) for(const v of entryKph){
    const result=maneuver(p,v,-.35,.65,false,sampleRoad,350);
    const key=p.id+' at '+v+' km/h';
    assert.deepEqual([...result.surfaces],['asphalt','ice'],key+': fixture must actually cross the transition');
    assert.ok(result.largestRoadFraction<1,key+': cut onto the shoulder');
    assert.ok(result.peak<2.8 && result.endSlip<.6 && result.settledAfter<.72,key+': snap on changing grip');
    assert.ok(result.peakYaw>1,key+': no turn registered');
  }
});
