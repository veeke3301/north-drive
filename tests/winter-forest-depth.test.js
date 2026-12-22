import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK,sampleRoad,terrainElevation} from '../src/road.js';
import {vegetation,winterBiome,growWinterSpruceDepth} from '../src/vegetation.js';
import {planWinterForestDepth,useWinterForestDepth,winterForestDepthAllowed} from '../src/winter-forest-depth.js';
import {pondSite} from '../src/roadside-pond.js';
import {planUtilityTile} from '../src/rural-utility-lines.js';
import {winterHomesteadSite} from '../src/winter-homestead.js';

test('forest depths only fill wooded areas, never scheduled landmarks or utility approaches',()=>{
 for(let i=-100;i<160;i++){
   const pond=pondSite(i,'winter',sampleRoad,terrainElevation);
   const lanes=planUtilityTile(i,'winter',sampleRoad);
   const allowed=winterForestDepthAllowed(i,pond);
   if(pond||winterHomesteadSite(i)||lanes.poles.length||lanes.spans.length)
     assert.equal(allowed,false,'occupied tile '+i);
   if(!allowed)assert.deepEqual(planWinterForestDepth({index:i,allowed}),[]);
 }
 for(const i of [1,2,3,4,5,6]){
   assert.deepEqual(planWinterForestDepth({index:i,allowed:true}),[],'natural winter meadow '+i);
 }
 for(const mobile of [false,true]){
   const woods=planWinterForestDepth({index:12,allowed:true,mobile});
   assert.ok(woods.length>=19&&woods.length<=40);
   assert.deepEqual([...new Set(woods.map(w=>w.side))].sort(),[-1,1]);
   assert.deepEqual([...new Set(woods.map(w=>w.layer))].sort(),[0,1]);
 }
});

test('winter backdrop is seeded globally, bounded, and lies outside the road with irregular depth',()=>{
 const plan=(index,opts={})=>planWinterForestDepth({index,allowed:true,...opts});
 for(const index of [-1000000,-18,11,12,17,1000000]){
   for(const mobile of [false,true]){
     const p=plan(index,{mobile}),after=plan(index+1,{mobile});
     assert.deepEqual(p,plan(index,{mobile}));
     assert.ok(p.length<=40);
     for(const w of p){
       assert.ok(w.s>=index*CHUNK+2&&w.s<(index+1)*CHUNK-2);
       assert.equal(w.offset,w.side*(w.h.width*.5+w.distance));
       assert.ok(w.distance>=29&&w.distance<=80);
       assert.ok(w.height>=8.5&&w.height<19.5);
       assert.ok(winterBiome(w.s,w.side).meadow<.57);
       for(const q of after)assert.ok(q.s-w.s>=4);
     }
   }
 }
 const original=plan(12),holder=original.find(x=>x.side===-1);
 const occupied=[[[holder.s,holder.distance,2.55]],[]],result=plan(12,{occupied});
 assert.ok(!result.some(w=>w.s===holder.s&&w.distance===holder.distance&&w.side===holder.side));
 assert.equal(occupied[0].length,1);
 assert.equal(useWinterForestDepth(38,{meadow:0,grove:0},true),false);
 assert.equal(useWinterForestDepth(46,{meadow:0,grove:0},true),true);
 assert.equal(useWinterForestDepth(46,{meadow:.66,grove:0},true),false);
 assert.equal(useWinterForestDepth(46,{meadow:0,grove:0},false),false);
});

test('deep conifer uses cheaper indexed, fully three-dimensional geometry with frosted ridges',()=>{
 const g=vegetation.spruceDepth,old=vegetation.spruceFar;
 assert.ok(g.index.count<=.58*old.index.count);
 const p=g.getAttribute('position'),colour=g.getAttribute('color'),n=g.getAttribute('normal');
 assert.equal(p.count,colour.count);assert.equal(p.count,n.count);
 assert.deepEqual([...g.index.array],[...growWinterSpruceDepth(651).index.array]);
 assert.deepEqual([...p.array],[...growWinterSpruceDepth(651).getAttribute('position').array]);
 g.computeBoundingBox();const {min,max}=g.boundingBox;
 assert.ok(min.y<=.01&&max.y>=.967);
 assert.ok(max.x-min.x>=.36&&max.z-min.z>=.35);
 let frost=0;
 for(let i=0;i<colour.count;i++)if(colour.getX(i)>.08)frost++;
 assert.ok(frost>2&&frost<.42*colour.count);
 assert.ok([...g.index.array].every(i=>i<p.count));
 assert.ok([...n.array].every(Number.isFinite));
});
