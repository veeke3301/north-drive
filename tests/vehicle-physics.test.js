import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,resetCar,stepCar} from '../src/physics.js';
import {DEFAULT_VEHICLE_ID,VEHICLES,VEHICLE_BY_ID,getVehicle} from '../src/vehicles.js';

const step=1/120;
const dry={width:10,grip:.79,surface:'asphalt',grade:0,curve:0,slope:0};
const ice={...dry,grip:.28,surface:'ice'};
const drive=(id, seconds, surface=dry, input={throttle:1})=>{
  const c=createCar(id);
  for(let i=0;i<Math.round(seconds/step);i++) stepCar(c,input,step,surface);
  return c;
};

test('garage profiles expose five immutable working setups with valid traction and limits',()=>{
  assert.deepEqual(VEHICLES.map(v=>v.id),['e34','priora','f90','jzx100','w212']);
  assert.deepEqual(VEHICLES.map(v=>v.drive),['RWD','FWD','AWD','RWD','AWD']);
  assert.deepEqual(VEHICLES.map(v=>v.name),[
    'BMW M5 E34','LADA Priora','BMW M5 F90','Toyota Mark II JZX100 Tourer V','Mercedes-Benz E63 AMG W212'
  ]);
  assert.equal(getVehicle('__proto__').id,DEFAULT_VEHICLE_ID);
  assert.equal(createCar().vehicleId,DEFAULT_VEHICLE_ID);
  for(const p of VEHICLES){
    assert.equal(VEHICLE_BY_ID[p.id],p);
    assert.ok(Object.isFrozen(p) && Object.isFrozen(p.gears));
    assert.ok(p.torqueNm>0 && p.mass>0 && p.redline>p.shiftUpRpm);
    assert.ok(p.drive==='RWD'? p.frontDrive===0 : p.drive==='FWD'? p.frontDrive===1 :
      p.frontDrive>0 && p.frontDrive<1);
    assert.ok(p.gears.every((ratio,i)=>ratio>0 && (i===0 || ratio<p.gears[i-1])));
  }
});

test('each car drives, reverses and resets without losing its selected profile',()=>{
  for(const profile of VEHICLES){
    const c=drive(profile.id,4);
    assert.ok(c.speed>30 && c.distance>10,profile.id+' accelerates');
    assert.ok(c.gear<=profile.gears.length && c.rpm<=profile.redline,profile.id+' uses its gearbox');
    const before={s:c.s,distance:c.distance,time:c.time};
    resetCar(c);
    assert.equal(c.vehicleId,profile.id);
    assert.equal(c.rpm,profile.idleRpm);
    assert.equal(c.speed,0);
    for(const key of Object.keys(before)) assert.equal(c[key],before[key]);
    const r=drive(profile.id,1.25,dry,{brake:1});
    assert.equal(r.gear,-1,profile.id+' enters reverse');
    assert.ok(r.v<0,profile.id+' reverses');
  }
});

test('AWD uses both axles on ice, while vehicle torque and transmission distinguish dry acceleration',()=>{
  const icySpeed=Object.fromEntries(VEHICLES.map(p=>[p.id,drive(p.id,4,ice).speed]));
  for(const id of ['f90','w212']) for(const other of ['e34','priora','jzx100']){
    assert.ok(icySpeed[id] > 1.65*icySpeed[other],id+' outlaunches '+other+' on ice');
  }
  const drySpeed=Object.fromEntries(VEHICLES.map(p=>[p.id,drive(p.id,10).speed]));
  assert.equal(new Set(Object.values(drySpeed).map(v=>Math.round(v))).size,VEHICLES.length);
  assert.ok(drySpeed.f90 > drySpeed.w212 && drySpeed.w212 > drySpeed.jzx100);
  assert.ok(drySpeed.jzx100 > drySpeed.e34 && drySpeed.e34 > drySpeed.priora);
});

test('the default E34 matches Stage 3 over snow, ice, steering and braking',()=>{
  const c=createCar();
  for(let i=0;i<2400;i++){
    const u={throttle:i<1850?.86:0,brake:i>1930?.52:0,
      steer:i>360&&i<1700?.36*Math.sin(i/90):0,handbrake:i>1100&&i<1180};
    stepCar(c,u,step,{...dry,grip:i<800?.79:i<1500?.41:.28,curve:.002*Math.sin(i/200),
      slope:.06*Math.sin(i/231),grade:.012*Math.cos(i/176)});
  }
  // Snapshot derived from the exact published Stage 3 vehicle simulation.
  assert.ok(Math.abs(c.s-34.88768715413373)<1e-8);
  assert.ok(Math.abs(c.offset-(-9.795935553949118))<1e-8);
  assert.ok(Math.abs(c.yaw-(-2.1312755779435744))<1e-8);
});
