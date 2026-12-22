import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';
import {pressDrivingKey} from '../src/drive-interruptions.js';
import {makeShiftQueue,SHIFT_KEYS,SHIFT_PEDALS} from '../src/manual-transmission.js';
import {normalizePreferences,readPreferences,writePreferences} from '../src/preferences.js';
import {VEHICLES} from '../src/vehicles.js';

const h=1/120,dry={width:40,surface:'asphalt',grip:.86,grade:0,curve:0,slope:0};
const manual=(c,input={},frames=1)=>{
 for(let i=0;i<frames;i++)stepCar(c,{transmission:'manual',...input},h,dry);
};
test('manual setting is opt-in, persistent, validated and reset-safe',()=>{
 const store={value:null,setItem(_k,v){this.value=v;},getItem(){return this.value;}};
 assert.equal(readPreferences(store).transmission,'auto');
 assert.equal(normalizePreferences({transmission:'bad'}).transmission,'auto');
 assert.ok(writePreferences(store,{transmission:'manual'}));
 assert.equal(readPreferences(store).transmission,'manual');
 assert.ok(writePreferences(store,{}));
 assert.equal(readPreferences(store).transmission,'auto');
});
test('one key edge provides one buffered pulse, clearing on interruption',()=>{
 const held=new Set(),shift=makeShiftQueue();
 const key=(code,repeat=false)=>{
   if(pressDrivingKey(held,{code,repeat}))shift.push(SHIFT_KEYS[code]);
 };
 key('ShiftLeft');key('ShiftLeft');key('ShiftLeft',true);
 assert.equal(shift.take(true),0);assert.equal(shift.take(),1);assert.equal(shift.take(),0);
 key('ControlRight');held.clear();shift.clear();key('ControlRight',true);
 assert.equal(shift.take(),0);
 key('ControlRight');assert.equal(shift.take(),-1);
 shift.push(SHIFT_PEDALS['shift-up']);shift.push(SHIFT_PEDALS['shift-down']);shift.push(1);
 assert.deepEqual([shift.take(),shift.take(),shift.take()],[1,-1,0]);
});
test('manual holds first at the rev limiter while original automatic still shifts in all five cars',()=>{
 for(const p of VEHICLES){
   const a=createCar(p.id),b=createCar(p.id),ref=createCar(p.id);
   for(let i=0;i<16*120;i++){
     manual(a,{throttle:1});
     stepCar(b,{throttle:1,transmission:'auto',shift:i%40===0?1:-1},h,dry);
     stepCar(ref,{throttle:1},h,dry);
   }
   const kmh=p.redline*(2*Math.PI*p.wheelRadius)/(60*p.gears[0]*p.finalDrive)*3.6;
   assert.equal(a.gear,1);assert.ok(a.speed>kmh*.9&&a.speed<kmh*1.013,p.id);
   assert.ok(b.gear>1&&b.speed>a.speed);
   assert.deepEqual(b,ref);
 }
});
test('shift changes actual ratios, uses clutch delay, protects overrev and preserves pedal reverse',()=>{
 for(const p of VEHICLES){
   const c=createCar(p.id);
   manual(c,{shift:-1});assert.equal(c.gear,1);
   manual(c,{shift:1});assert.equal(c.gear,2);assert.ok(c.shiftTime>.09);
   manual(c,{shift:1});assert.equal(c.gear,2,'clutch busy');
   manual(c,{},90);assert.equal(c.gear,2,'no idle downshift in manual');
   manual(c,{shift:-1});assert.equal(c.gear,1);
   const v=p.redline*1.12*2*Math.PI*p.wheelRadius/(60*p.gears[0]*p.finalDrive);
   Object.assign(c,{v,gear:2,shiftTime:0});
   manual(c,{shift:-1});assert.equal(c.gear,2,'unsafe downshift stays in gear');
   manual(c,{shift:1});assert.equal(c.gear,3,'safe upshift');
   for(const g of [1,p.gears.length]){
     const atLimit={...createCar(p.id),gear:g};
     manual(atLimit,{shift:g===1?-1:1});assert.equal(atLimit.gear,g);
   }
   const first={...createCar(p.id),v:6,gear:1,rpm:2400},second={...first,gear:2};
   manual(first,{throttle:.2});manual(second,{throttle:.2});
   assert.ok(first.v>second.v,p.id+': actual torque increases in lower gear');
   const reverse=createCar(p.id);
   manual(reverse,{brake:1},72);assert.equal(reverse.gear,-1);assert.ok(reverse.v<0);
   manual(reverse,{shift:1});assert.equal(reverse.gear,-1,'shift does not jump from reverse');
   manual(reverse,{throttle:1},100);assert.equal(reverse.gear,1);assert.ok(reverse.v>0);
 }
});
