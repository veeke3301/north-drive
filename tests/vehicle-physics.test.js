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

test('default E34 preserves 0.4.1 straight acceleration and braking across all three surfaces',()=>{
  // The earlier Stage 3 cornering golden is superseded by stability.test.js.
  // These values were measured on the exact released 0.4.1 with zero steer.
  for(const [surface,grip,meters,kph] of [
    ['asphalt',.79,267.11176170885096,27.83549427113542],
    ['snow',.43,160.09319922279673,21.095374187840562],
    ['ice',.28,100.34217886726026,12.613998569577857],
  ]){
    const c=createCar();
    for(let i=0;i<1800;i++){
      const u=i<1200?{throttle:.86}:i<1600?{brake:1}:{throttle:0};
      stepCar(c,u,step,{...dry,width:200,grip,surface});
    }
    assert.ok(Math.abs(c.s-meters)<1e-8,surface+' position');
    assert.ok(Math.abs(c.speed-kph)<1e-8,surface+' speed');
    assert.equal(c.yaw,0);
    assert.equal(c.vy,0);
  }
});
