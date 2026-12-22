import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {wetRoadFilm,wetRoadUV,wetRoadMask,makeWetAsphalt} from '../src/wet-asphalt.js';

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
   assert.equal(fallback.material.color.getHex(),dry.color.getHex());
   assert.equal(fallback.material.envMap,null);assert.equal(fallback.film.image.data.length,64*128*4);
   assert.equal(fallback.material.customProgramCacheKey(),'nd-wet-film-low-1');fallback.dispose();
 }
 const wet=makeWetAsphalt(dry,a);
 assert.equal(wet.material.isMeshPhysicalMaterial,true);assert.equal(wet.material.envMap,a.environment);
 assert.equal(wet.material.vertexColors,dry.vertexColors);assert.equal(wet.material.side,dry.side);
 assert.equal(wet.material.metalness,0);assert.equal(wet.material.roughness,dry.roughness);
 assert.notEqual(wet.material.color,dry.color);assert.equal(dry.color.getHex(),0xffffff);
 assert.equal(wet.coat.image.data.length,64*128*4);assert.equal(wet.coat,wet.film);
 assert.equal(wet.material.clearcoatMap,null,'Sample the shared atlas once, not again in clear coat');
 let disposed=0;for(const x of [wet.material,wet.coat])x.addEventListener('dispose',()=>disposed++);
 wet.dispose();assert.equal(disposed,2);
});

test('the packed film is seamless for forward and backward chunks and drier in the wheel tracks',()=>{
 const stats={tracks:0,around:0};
 for(let i=0;i<120;i++){
   const v=i/119;
   for(const tile of [-201,-2,-1,0,1,2,501]){
     const a=wetRoadUV(2.4,tile,1),b=wetRoadUV(2.4,tile+1,0);
     for(const [j,z] of wetRoadFilm(...a).entries())assert.ok(Math.abs(z-wetRoadFilm(...b)[j])<1e-12);
   }
   for(const side of [-1,1]){
     const mask=x=>wetRoadFilm(wetRoadUV(side*x,0,0)[0],v)[0];
     stats.tracks+=mask(1.11)+mask(2.57);stats.around+=mask(.62)+mask(1.92);
   }
 }
 const ratio=stats.tracks/stats.around;
 assert.ok(ratio>.82&&ratio<.95,'Tracks should be slightly drier, not a painted line: '+ratio);
});

test('both wet materials issue one shared atlas sample and do not compile a probe on Low',()=>{
 const dry=new T.MeshStandardMaterial({roughness:.86});
 for(const quality of ['low','balanced']){
   const {material,film,dispose}=makeWetAsphalt(dry,{wetness:.75,environment:new T.Texture(),season:'summer',quality,mobile:quality==='low'});
   const shader={uniforms:{},vertexShader:'#include <common>\n#include <uv_vertex>',fragmentShader:
     '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <lights_physical_fragment>\n#include <lights_fragment_end>'};
   material.onBeforeCompile(shader);
   assert.equal(shader.uniforms.ndRoadFilm.value,film);assert.equal(shader.uniforms.ndRoadWet.value,.75);
   assert.equal(shader.fragmentShader.match(/texture2D\(ndRoadFilm/g).length,1);
   assert.equal(shader.fragmentShader.includes('hemisphereLights[0].skyColor'),quality==='low');
   assert.equal(shader.fragmentShader.includes('material.clearcoat*=ndFilm.x'),quality==='balanced');
   assert.match(shader.vertexShader,/vNdFilmUv=ndFilmUv/);
   assert.ok(film.generateMipmaps);
   dispose();
 }
 assert.equal(dry.onBeforeCompile.toString(),T.Material.prototype.onBeforeCompile.toString());
});
