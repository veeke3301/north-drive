import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleSummerRoad as road,summerTerrain as terrain} from '../src/season.js';
import {summerLandscape} from '../src/summer-assets.js';
import {fieldForTile,cultivated} from '../src/farmland.js';
import {pondSite} from '../src/roadside-pond.js';
import {stopSite} from '../src/route-stops.js';
import {crossingSite} from '../src/summer-crossing.js';
import {fieldAccessSite,fieldAccessPoint} from '../src/summer-field-access.js';
import {createSummerChunk} from '../src/summer-map.js';

test('one access connects the existing shoulder to the cultivated field without crossing pavement',()=>{
 for(let i=-25;i<=65;i++)assert.equal(Boolean(fieldAccessSite(i,fieldForTile(i,road,summerLandscape))),i===16);
 const f=fieldForTile(16,road,summerLandscape),a=fieldAccessSite(16,f);
 assert.equal(stopSite(16,'summer'),null);assert.equal(crossingSite(16,road),null);assert.equal(pondSite(16,'summer',road,terrain),null);
 for(let i=0;i<=100;i++)for(const w of [-1,0,1]){
   const {s,o}=fieldAccessPoint(a,i/100,w,road);
   assert.ok(s>=1280&&s<1360&&o< -road(s).width*.5-.0749);
 }
 const start=fieldAccessPoint(a,0,0,road),gate=fieldAccessPoint(a,.58,0,road),end=fieldAccessPoint(a,1,0,road);
 assert.equal(cultivated(f,start.s,start.o),0);
 const edge=cultivated(f,gate.s,gate.o);assert.ok(edge>.35&&edge<.6);
 assert.equal(cultivated(f,end.s,end.o),1);
});
test('one inexpensive mesh for the open gate and feathered driveway',()=>{
 for(const mobile of [false,true]){
   const c=createSummerChunk(16,mobile),mesh=c.getObjectByName('summer:field-access');
   assert.equal(c.children.filter(o=>o.name==='summer:field-access').length,1);
   assert.ok(mesh.isMesh&&mesh.frustumCulled&&!mesh.castShadow&&mesh.material.alphaHash);
   assert.ok(mesh.geometry.index.count/3<720);
   const a=mesh.geometry.getAttribute('color');assert.equal(a.itemSize,4);
   assert.ok(a.array.every(Number.isFinite));
   assert.ok(Array.from({length:a.count},(_,i)=>a.getW(i)).some(x=>x>0&&x<1));
   assert.equal(createSummerChunk(17,mobile).getObjectByName('summer:field-access'),undefined);
 }
});
