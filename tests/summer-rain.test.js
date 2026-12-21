import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {RAIN_ROUTE,RAIN_LEVEL,nextRainWiper,normalizeRainWiper,readSummerRain,writeSummerRain} from '../src/summer-rain.js';
import {rainLineCount,createRainField} from '../src/rain-field.js';
import {climateProfile} from '../src/scene-lighting.js';

test('rain is a distinct optional summer lighting profile and wiper selector with dry-compatible storage',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 assert.equal(readSummerRain(storage),false);
 assert.equal(writeSummerRain(storage,true),true);assert.equal(readSummerRain(storage),true);
 assert.equal(writeSummerRain(storage,false),true);assert.equal(readSummerRain(storage),false);
 assert.equal(readSummerRain({getItem(){throw Error('disabled');}}),false);
 assert.deepEqual(['auto','off','slow','medium','fast'].map(nextRainWiper),['off','slow','medium','fast','auto']);
 assert.equal(normalizeRainWiper('fake'),'auto');
 const wet=climateProfile(RAIN_ROUTE),dry=climateProfile('summer'),winter=climateProfile('winter');
 assert.ok(RAIN_LEVEL>.3&&RAIN_LEVEL<.65);assert.ok(wet.energy<dry.energy&&wet.desktopFog>dry.desktopFog);
 assert.equal(wet.sunDisc,0);assert.notEqual(wet.top,winter.top);assert.equal(dry.sunDisc,undefined);
});

test('one bounded rain draw follows the rebased rover; low/reduced modes leave modest visible rain',()=>{
 const f=createRainField(true),a=new Vector3(2,3,4),b=new Vector3(-.2,0,-.979796);
 assert.equal(f.mesh.visible,false);assert.equal(f.count(),0);
 let original=f.mesh.geometry.getAttribute('position').array;
 assert.equal(original.length,rainLineCount(true,'high')*6);
 f.update(a,b,0,'high',false);assert.equal(f.count(),128);assert.equal(f.mesh.geometry.drawRange.count,256);
 const sample=original.slice(0,6);f.update(a,b,.2,'high',false);
 assert.notDeepEqual(original.slice(0,6),sample);
 f.update(a,b,2,'low',true);assert.ok(f.count()>25&&f.count()<128);
 const still=original.slice(0,6);a.x=-78;f.update(a,b,9,'low',true);
 assert.equal(f.mesh.position.x,-78);assert.deepEqual(original.slice(0,6),still);
 assert.equal(f.mesh.geometry.getAttribute('position').array,original);
 let disposed=0;f.mesh.geometry.addEventListener('dispose',()=>disposed++);f.mesh.material.addEventListener('dispose',()=>disposed++);
 f.dispose();assert.equal(disposed,2);
});
