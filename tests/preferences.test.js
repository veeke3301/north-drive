import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PREFERENCE_KEY, DEFAULT_PREFERENCES, normalizePreferences, readPreferences,
  writePreferences, qualityProfile
} from '../src/preferences.js';

const storage = () => {
  const values = new Map();
  return { getItem(key) { return values.get(key) ?? null; }, setItem(key, value) { values.set(key, value); } };
};

test('preferences round-trip without leaking unknown properties or mutating defaults', () => {
  const store = storage();
  const values = {...DEFAULT_PREFERENCES, quality:'low', volume:35, engine:65, environment:25,
    steering:120, touchMode:'wheel', swapSides:true, reducedMotion:true, haptics:true};
  assert.ok(writePreferences(store,{...values,spoof:'missing'}));
  assert.deepEqual(readPreferences(store),values);
  assert.deepEqual(JSON.parse(store.getItem(PREFERENCE_KEY)),values);
  assert.equal(DEFAULT_PREFERENCES.touchMode,'buttons');
});

test('unavailable storage and malformed or out-of-range settings recover safe values', () => {
  const store = storage();
  store.setItem(PREFERENCE_KEY,'invalid json');
  assert.deepEqual(readPreferences(store),DEFAULT_PREFERENCES);
  const denied = {getItem(){throw Error('disabled');}, setItem(){throw Error('disabled');}};
  assert.deepEqual(readPreferences(denied),DEFAULT_PREFERENCES);
  assert.equal(writePreferences(denied,DEFAULT_PREFERENCES),false);
  assert.equal(writePreferences(null,DEFAULT_PREFERENCES),false);
  const raw = JSON.parse('{"quality":"fake","touchMode":0,"volume":200,"engine":-1,"environment":null,"steering":-60,"haptics":"true","__proto__":{"bad":1}}');
  assert.deepEqual(normalizePreferences(raw),{...DEFAULT_PREFERENCES,volume:100,engine:0,steering:55});
});

test('graphic profiles are ordered and automatic resolution starts lighter on phone', () => {
  const [low,balanced,high] = ['low','balanced','high'].map(k=>qualityProfile(k,false));
  assert.ok(low.scale < balanced.scale && balanced.scale < high.scale);
  assert.ok(low.snow < balanced.snow && balanced.snow < high.snow);
  assert.equal(high.shadows,true);
  assert.equal(low.shadows,false);
  assert.deepEqual(qualityProfile('auto',true),{...balanced,adaptive:true});
  assert.deepEqual(qualityProfile('auto',false),{...high,adaptive:true});
  low.scale = 999;
  assert.ok(qualityProfile('low',false).scale < 1);
});

test('touch appearance is bounded and round-trips with legacy controls',()=>{
 const legacy={touchMode:'wheel',swapSides:true,transmission:'manual',engine:35};
 const before=normalizePreferences(legacy);
 assert.equal(before.touchSize,100);assert.equal(before.touchOpacity,100);
 for(const k of Object.keys(legacy))assert.equal(before[k],legacy[k]);
 const s=storage();
 assert.ok(writePreferences(s,{...legacy,touchSize:123.9,touchOpacity:72.4}));
 const restored=readPreferences(s);
 assert.equal(restored.touchSize,124);assert.equal(restored.touchOpacity,72);
 for(const k of Object.keys(legacy))assert.equal(restored[k],legacy[k]);
 assert.deepEqual([normalizePreferences({touchSize:0}).touchSize,normalizePreferences({touchOpacity:200}).touchOpacity],[80,100]);
 assert.deepEqual([normalizePreferences({touchSize:Infinity}).touchSize,normalizePreferences({touchOpacity:'85'}).touchOpacity],[100,100]);
});

test('trip card and digital instruments are independently persisted; immersive mode is transient',()=>{
 const s=storage(), legacy={quality:'balanced',swapSides:true};
 for(const value of [undefined,0,'false',null]){
  const cfg=normalizePreferences({...legacy,showJourney:value,showInstruments:value});
  assert.equal(cfg.showJourney,true);assert.equal(cfg.showInstruments,true);
 }
 for(const showJourney of [false,true])for(const showInstruments of [false,true]){
  assert.ok(writePreferences(s,{...legacy,showJourney,showInstruments,hudHidden:true}));
  const read=readPreferences(s);
  assert.deepEqual([read.showJourney,read.showInstruments,read.swapSides],[showJourney,showInstruments,true]);
  assert.ok(!Object.hasOwn(read,'hudHidden'));
 }
});
