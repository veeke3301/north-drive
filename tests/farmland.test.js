import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshStandardMaterial} from 'three';
import {sampleSummerRoad as road} from '../src/season.js';
import {summerLandscape as biome} from '../src/summer-assets.js';
import {createSummerChunk} from '../src/summer-map.js';
import {cultivated,farmlandMaterial,fieldCoordinates,fieldForTile} from '../src/farmland.js';

test('cultivation starts after the introduction and preserves the road, clear verge and opposite side',()=>{
 for(let i=0;i<12;i++)assert.equal(fieldForTile(i,road,biome),null);
 const f=fieldForTile(16,road,biome);
 assert.equal(f.s,1352);assert.equal(f.side,-1);assert.equal(f.kind,1);
 for(let d=-165;d<=165;d+=3){
   const s=f.s+d;
   for(let o=-9;o<=80;o++)assert.equal(cultivated(f,s,o),0);
 }
 assert.equal(cultivated(f,f.s,-31),1);
 assert.equal(cultivated(f,f.s,-96),0);
 assert.equal(cultivated(f,f.s+142,-31),0);
 const catalogue=new Map();
 for(let i=12;i<320;i++){
   const f=fieldForTile(i,road,biome);if(!f)continue;
   assert.deepEqual(fieldForTile(i,road,biome),f);catalogue.set(f.s,f);
 }
 assert.ok(catalogue.size>8&&catalogue.size<26);
 assert.deepEqual(new Set([...catalogue.values()].map(f=>f.kind)),new Set([0,1]));
 assert.deepEqual(new Set([...catalogue.values()].map(f=>f.side)),new Set([-1,1]));
});
test('field data joins adjacent chunks and appears only on the correct terrain ribbon',()=>{
 const s=1280,x=-37;
 const f=fieldForTile(15,road,biome),g=fieldForTile(16,road,biome);
 assert.deepEqual(f,g);
 assert.deepEqual(fieldCoordinates(f,s,x,road(s)),fieldCoordinates(g,s,x,road(s)));
 const a=createSummerChunk(15,true),b=createSummerChunk(16,true);
 for(const c of [a,b]){
   assert.ok(!c.children[0].geometry.getAttribute('ndField'));
   assert.ok(!c.children[2].geometry.getAttribute('ndField'));
   assert.equal(c.children[1].material.name,'summer:farmland');
   const p=c.children[1].geometry.getAttribute('ndField');
   assert.equal(p.itemSize,4);assert.ok(p.array.every(Number.isFinite));
 }
 const left=a.children[1].geometry.getAttribute('ndField'),right=b.children[1].geometry.getAttribute('ndField');
 const count=left.count/41;assert.equal(right.count/41,count);
 for(let i=0;i<count*4;i++)assert.equal(left.array[(left.count-count)*4+i],right.array[i]);
});
test('the existing lit terrain material uses derivative-based stripe filtering',()=>{
 const source=new MeshStandardMaterial({vertexColors:true});
 const mat=farmlandMaterial(source);
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>'};
 mat.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/attribute vec4 ndField/);
 assert.match(shader.fragmentShader,/fwidth\(vNdField.x\)/);
 assert.match(shader.fragmentShader,/diffuseColor.rgb=mix/);
 assert.notEqual(mat,source);assert.equal(mat.vertexColors,true);
});
