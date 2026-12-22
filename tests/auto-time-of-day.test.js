import test from 'node:test';
import assert from 'node:assert/strict';
import {bindTimeOfDay} from '../src/time-of-day-control.js';
import {advanceClockMinute,AUTO_TIME_KEY,createDrivingClock,proposedMinutes,readAutoTime,readMinutes,reflectionMinute} from '../src/time-of-day.js';

class Field extends EventTarget{
 setAttribute(k,v){this[k]=v;}
 get valueAsNumber(){return Number(this.value);}
 toggle(on){this.checked=on;this.dispatchEvent(new Event('change'));}
 move(value,commit=true){this.value=String(value);this.dispatchEvent(new Event('input'));
   if(commit)this.dispatchEvent(new Event('change'));
 }
}
function setup(values={}){
 const store=new Map(Object.entries(values));
 const api={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const automatic=new Field(),checkbox=new Field(),slider=new Field(),changes=[];
 const controller=bindTimeOfDay({automatic,checkbox,slider,label:new Field(),range:new Field(),storage:()=>api,route:()=>'summer-rain',
   onChange:(minute,{commit})=>changes.push([minute,commit])});
 return {api,automatic,checkbox,slider,changes,controller};
}

test('automatic clock is opt-in, persists only its mode, and runs only for an open driving trip',()=>{
 const {api,automatic,changes,controller:c}=setup();
 assert.equal(automatic.checked,false);assert.equal(c.current(),null);
 c.beginTrip();c.advance(14400);c.endTrip();assert.deepEqual(changes,[]);
 automatic.toggle(true);assert.equal(readAutoTime(api),true);c.advance(600);assert.equal(c.current(),null);
 c.beginTrip();const s=proposedMinutes('summer-rain');assert.deepEqual(changes,[[s,true]]);
 c.advance(1.9);c.advance(0);c.advance(-10);c.advance(Infinity);assert.deepEqual(changes,[[s,true]]);
 c.advance(.2);assert.equal(c.current(),s+1);
 c.advance(118);assert.equal(c.current(),s+60);
 c.endTrip();c.advance(600);assert.equal(c.current(),null);
 c.beginTrip();assert.equal(c.current(),s);assert.equal(readMinutes(api),null,'the progressed time is never saved as manual');
 automatic.toggle(false);assert.equal(c.current(),null);assert.equal(readAutoTime(api),false);
});

test('automatic mode starts from manual time, wraps at midnight, and disables back to the same manual value',()=>{
 const {api,automatic,checkbox,slider,changes,controller:c}=setup({[AUTO_TIME_KEY]:'1'});
 assert.equal(automatic.checked,true);assert.equal(c.current(),null);
 checkbox.toggle(true);slider.move(1439);c.beginTrip();assert.equal(c.current(),1439);
 c.advance(2);assert.equal(c.current(),0);c.advance(2);assert.equal(c.current(),1);
 assert.equal(readMinutes(api),1439);
 automatic.toggle(false);assert.equal(c.current(),1439);c.advance(20);assert.equal(c.current(),1439);
 automatic.toggle(true);c.advance(2);assert.equal(c.current(),0);
 slider.move(721,false);assert.deepEqual(changes.at(-1),[721,false]);assert.equal(readMinutes(api),1439);
 c.commit();assert.deepEqual(changes.at(-1),[721,true]);assert.equal(readMinutes(api),721);
 c.reset();assert.equal(automatic.checked,false);assert.equal(c.current(),null);assert.equal(readMinutes(api),null);assert.equal(readAutoTime(api),false);
});

test('two-hour reflection anchors change at 240-second intervals over two automatic day cycles',()=>{
 const jumps=[],start=539;
 let last=reflectionMinute(start);
 for(let t=1;t<=5760;t++){
   const anchor=reflectionMinute(advanceClockMinute(start,t));
   if(anchor!==last){jumps.push(t);last=anchor;}
 }
 assert.equal(jumps[0],2);assert.equal(jumps.length,24);
 for(let j=1;j<jumps.length;j++)assert.equal(jumps[j]-jumps[j-1],240);
});


test('active wall clock counts low-frame-rate driving, never pauses or huge scheduling gaps',()=>{
 const clock=createDrivingClock();assert.equal(clock.delta(1000,true),0);
 const durations=[clock.delta(1600,true),clock.delta(2500,true),clock.delta(3000,true)];
 assert.equal(durations.reduce((sum,d)=>sum+d,0),2);
 assert.equal(advanceClockMinute(1439,durations.reduce((sum,d)=>sum+d,0)),0);
 clock.reset();assert.equal(clock.delta(29000,true),0,'explicit pause or restart');
 assert.equal(clock.delta(30000,false),0,'hidden document');
 assert.equal(clock.delta(94000,true),0,'first visible frame cannot charge background time');
 assert.equal(clock.delta(110000,true),0,'very long visible-frame disruption counts zero');
 assert.equal(clock.delta(110130,true),.13,'next valid frame recovers immediately');
});
