import test from 'node:test';
import assert from 'node:assert/strict';
import {bindWebGLRecovery,restoreGraphicsState} from '../src/webgl-recovery.js';

test('loss preserves the screen, but a live drive and its settings always recover paused',()=>{
 for(const [state,previous,target] of [
   ['driving',null,'paused'],['paused',null,'paused'],['settings','paused','paused'],
   ['settings','menu','menu'],['garage',null,'garage'],['menu',null,'menu'],
 ])assert.equal(restoreGraphicsState(state,previous),target);
});

test('each real graphics loss triggers one suspension and exactly one restore',()=>{
 const canvas=new EventTarget(),calls=[];
 bindWebGLRecovery(canvas,{suspend(){calls.push('stop');return 'paused';},restore(target){calls.push(target);}});
 const lose=()=>new Event('webglcontextlost',{cancelable:true});
 const restored=()=>new Event('webglcontextrestored');
 canvas.dispatchEvent(restored());assert.deepEqual(calls,[]);
 assert.equal(canvas.dispatchEvent(lose()),false,'allow the browser to restore graphics');
 assert.equal(canvas.dispatchEvent(lose()),false);
 canvas.dispatchEvent(restored());canvas.dispatchEvent(restored());
 assert.deepEqual(calls,['stop','paused']);
 canvas.dispatchEvent(lose());canvas.dispatchEvent(restored());
 assert.deepEqual(calls,['stop','paused','stop','paused']);
});
