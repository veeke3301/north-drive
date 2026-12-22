import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_LAYOUT,normalizeLayout,placeInGroup,setAppearance} from '../src/touch-layout.js';
import {normalizePreferences,readPreferences,writePreferences} from '../src/preferences.js';
test('layout rejects duplicate, mixed and unsupported controls and untrusted scalar values',()=>{
 const raw=JSON.parse('{"steering":["left","left"],"pedals":["left","right","brake"],"overrides":{"left":{"size":400,"opacity":-10},"right":{"size":"80","opacity":null},"__proto__":{"size":100}}}');
 assert.deepEqual(normalizeLayout(raw),{...DEFAULT_LAYOUT,overrides:{left:{size:125,opacity:70}}});
 assert.deepEqual(normalizeLayout(null),DEFAULT_LAYOUT);assert.deepEqual(normalizePreferences({}).touchLayout,DEFAULT_LAYOUT);
});
test('a permutation stays inside its group and its appearance follows the actual action, not the slot',()=>{
 let l=placeInGroup(DEFAULT_LAYOUT,'throttle',0);
 assert.deepEqual(l.pedals,['throttle','handbrake','brake']);assert.deepEqual(DEFAULT_LAYOUT.pedals,['handbrake','brake','throttle']);
 l=placeInGroup(l,'right',0);l=setAppearance(l,'throttle','size',124);l=setAppearance(l,'throttle','opacity',80);
 assert.deepEqual(l.overrides,{throttle:{size:125,opacity:80}});assert.deepEqual(placeInGroup(l,'right',2),l);
 const box={setItem(k,v){this.v=v},getItem(){return this.v}};
 assert.ok(writePreferences(box,{touchLayout:l,touchSize:85,volume:43}));assert.deepEqual(readPreferences(box).touchLayout,l);
 assert.equal(readPreferences(box).volume,43);assert.deepEqual(setAppearance(setAppearance(l,'throttle','size',null),'throttle','opacity',null).overrides,{});
});
