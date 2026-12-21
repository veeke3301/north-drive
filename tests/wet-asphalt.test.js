import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {wetRoadMask,makeWetAsphalt} from '../src/wet-asphalt.js';

test('the patterned wet film is periodic, deterministic and not a uniform mirror',()=>{
 let lo=1,hi=0;
 for(let i=0;i<36;i++)for(let j=0;j<38;j++){
   const u=i/35,v=j/37,f=wetRoadMask(u,v);lo=Math.min(lo,f);hi=Math.max(hi,f);
   assert.ok(Math.abs(f-wetRoadMask(u+1,v-1))<1e-12);
 }
 assert.ok(lo<.2 && hi>.72 && hi<=1);
});

test('preview is opt-in summer pavement only, with bounded texture and unchanged dry material',()=>{
 const dry=new T.MeshStandardMaterial({color:0xffffff,roughness:.86,vertexColors:true,side:T.DoubleSide});
 const a={wetness:1,environment:new T.Texture(),season:'summer',quality:'balanced',mobile:true};
 for(const options of [{wetness:0},{season:'winter'}])assert.equal(makeWetAsphalt(dry,{...a,...options}),null);
 for(const options of [{environment:null},{quality:'low'}]){
   const fallback=makeWetAsphalt(dry,{...a,...options});
   assert.equal(fallback.coat,null);assert.equal(fallback.material.isMeshPhysicalMaterial,undefined);
   assert.notEqual(fallback.material.color.getHex(),dry.color.getHex());fallback.dispose();
 }
 const wet=makeWetAsphalt(dry,a);
 assert.equal(wet.material.isMeshPhysicalMaterial,true);assert.equal(wet.material.envMap,a.environment);
 assert.equal(wet.material.vertexColors,dry.vertexColors);assert.equal(wet.material.side,dry.side);
 assert.equal(wet.material.metalness,0);assert.ok(wet.material.roughness<dry.roughness);
 assert.notEqual(wet.material.color.getHex(),dry.color.getHex());assert.equal(dry.color.getHex(),0xffffff);
 assert.equal(wet.coat.image.data.length,64*64*4);assert.equal(wet.coat.repeat.y*20,1);
 let disposed=0;for(const x of [wet.material,wet.coat])x.addEventListener('dispose',()=>disposed++);
 wet.dispose();assert.equal(disposed,2);
});
