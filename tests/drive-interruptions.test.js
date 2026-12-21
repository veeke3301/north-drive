import test from 'node:test';
import assert from 'node:assert/strict';
import {bindDriveInterruptions,pressDrivingKey} from '../src/drive-interruptions.js';

test('clear on pause/restart never rearms throttle/steering/handbrake from OS autorepeats',()=>{
 const held=new Set();
 const codes=['KeyW','ArrowUp','KeyA','ArrowLeft','Space'];
 for(const code of codes)assert.equal(pressDrivingKey(held,{code,repeat:false}),true);
 for(const code of codes)assert.equal(pressDrivingKey(held,{code,repeat:true}),false);
 assert.equal(held.size,codes.length);
 held.clear();
 for(const code of codes)assert.equal(pressDrivingKey(held,{code,repeat:true}),false);
 assert.equal(held.size,0);
 assert.equal(pressDrivingKey(held,{code:'KeyW',repeat:false}),true);
 assert.deepEqual([...held],['KeyW']);
});

test('visible-window focus loss, hidden tabs and pagehide interrupt; regaining focus does not resume',()=>{
 const win=new EventTarget(),doc=new EventTarget();doc.hidden=false;
 let count=0;bindDriveInterruptions(win,doc,()=>count++);
 win.dispatchEvent(new Event('blur'));assert.equal(count,1);
 win.dispatchEvent(new Event('focus'));assert.equal(count,1);
 doc.dispatchEvent(new Event('visibilitychange'));assert.equal(count,1);
 doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));assert.equal(count,2);
 win.dispatchEvent(new Event('pagehide'));assert.equal(count,3);
 win.dispatchEvent(new Event('pageshow'));assert.equal(count,3);
});
