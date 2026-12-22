import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_DRIVE_KEYS as defaults,assignDrivingKey,drivingKeyMap,keyTitle,normalizeDriveKeys} from '../src/drive-keys.js';
import {readPreferences,writePreferences} from '../src/preferences.js';

const key=(code,options={})=>({code,...options});
test('default primary and arrow bindings exactly match the old driving keyboard',()=>{
 assert.deepEqual({...drivingKeyMap()},{
  ArrowUp:'throttle',ArrowDown:'brake',ArrowLeft:'left',ArrowRight:'right',
  KeyW:'throttle',KeyS:'brake',KeyA:'left',KeyD:'right',Space:'handbrake',
 });
 assert.equal(keyTitle('KeyW'),'W');assert.equal(keyTitle('Digit6'),'6');assert.equal(keyTitle('Space'),'Пробел');
});
test('five valid bindings save and read; old or malformed saves stay driveable',()=>{
 let data=null;
 const storage={getItem:()=>data,setItem:(_,s)=>{data=s;}};
 const all={throttle:'KeyJ',brake:'KeyK',left:'KeyU',right:'KeyI',handbrake:'Digit7'};
 assert.deepEqual(readPreferences(storage).driveKeys,defaults);
 assert.equal(writePreferences(storage,{volume:40,driveKeys:all}),true);
 const prefs=readPreferences(storage),map=drivingKeyMap(prefs.driveKeys);
 assert.deepEqual(prefs.driveKeys,all);assert.equal(prefs.volume,40);
 for(const [action,code] of Object.entries(all))assert.equal(map[code],action);
 for(const code of Object.values(defaults))assert.equal(map[code],undefined);
 assert.equal(map.ArrowUp,'throttle');assert.equal(map.ArrowLeft,'left');
 assert.deepEqual(normalizeDriveKeys({throttle:'KeyA'}),defaults);
 assert.deepEqual(normalizeDriveKeys({left:'ArrowDown',right:'KeyL',handbrake:5}),defaults);
 assert.deepEqual(normalizeDriveKeys(JSON.parse('{"__proto__":{"bad":1},"throttle":"Digit2"}')),
  {...defaults,throttle:'Digit2'});
});
test('assignment rejects duplicate, blank, reserved, system and modified events',()=>{
 for(const c of ['KeyC','KeyE','KeyH','KeyL','KeyM','KeyR','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ControlRight'])
  assert.match(assignDrivingKey(defaults,'throttle',key(c)).error,/используется игрой/,c);
 for(const c of ['Tab','Enter','F11','AltLeft','OSLeft','Unidentified','','Numpad1',undefined])
  assert.match(assignDrivingKey(defaults,'throttle',key(c)).error,/Выберите буквенную/,c);
 for(const flag of ['ctrlKey','shiftKey','metaKey','altKey','isComposing'])
  assert.match(assignDrivingKey(defaults,'throttle',key('KeyJ',{[flag]:true})).error,/без Ctrl/,flag);
 assert.match(assignDrivingKey(defaults,'throttle',key('KeyJ',{getModifierState:k=>k==='AltGraph'})).error,/без Ctrl/);
 assert.match(assignDrivingKey(defaults,'throttle',key('KeyA')).error,/Поворот влево/);
 assert.deepEqual(assignDrivingKey(defaults,'throttle',key('Digit7')).keys,{...defaults,throttle:'Digit7'});
 assert.deepEqual(assignDrivingKey(defaults,'throttle',key('KeyW')).keys,defaults);
 assert.ok(assignDrivingKey(defaults,'camera',key('KeyJ')).error);
});
