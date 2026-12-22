import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CHUNK,worldPoint} from '../src/road.js';
import {stopSite} from '../src/route-stops.js';
import {roadForSeason,terrainForSeason,MAPS} from '../src/season.js';
import {addRoutePanel,routePanelSite,routePanelPose} from '../src/route-panels.js';

test('route IDs match the game; bus panels only lead to real shelters in their own tile',()=>{
 for(const season of ['winter','summer']){
  let stops=0,confirmations=0;
  for(let i=-500;i<3000;i++){
   const p=routePanelSite(i,season);assert.deepEqual(p,routePanelSite(i,season));
   assert.ok(p||(!stopSite(i,season)&&i%12!==0)||i<0);
   if(!p)continue;
   assert.equal(Math.floor(p.s/CHUNK),i);assert.ok(i>=0);
   if(p.kind==='route'){assert.equal(i%12,0);assert.equal(p.number,MAPS[season].number);assert.equal(p.text,MAPS[season].name.toUpperCase());confirmations++;}
   else{assert.equal(stopSite(i,season).s-p.s,21);stops++;}
  }
  assert.ok(stops>150&&confirmations>150);
 }
 assert.equal(routePanelSite(1,'unknown'),null);assert.equal(routePanelSite(NaN,'winter'),null);
});
test('both seasonal boards face the incoming right-hand lane and clear the whole road',()=>{
 for(const season of ['winter','summer']){
  const road=roadForSeason(season),terrain=terrainForSeason(season);
  for(const i of [0,12,24,36,12000,120000]){
   const site=routePanelSite(i,season),origin=worldPoint(i*CHUNK,0,0,road(i*CHUNK));
   const point=(s,o,y,h)=>{const a=worldPoint(s,o,y,h);return [a[0]-origin[0],a[1],a[2]-origin[2]];};
   const {at,yaw}=routePanelPose(site,{road,terrain,point}),prior=road(site.s-20);
   const from=point(site.s-20,prior.width*.25,1.3,prior),dx=from[0]-at[0],dz=from[2]-at[2];
   assert.ok((Math.sin(yaw)*dx+Math.cos(yaw)*dz)/Math.hypot(dx,dz)>.96);
   assert.ok(site.verge-site.width*.5>1.3);
   assert.ok(Math.max(Math.abs(at[0]),Math.abs(at[2]))<CHUNK+6);
  }
 }
});
test('one opaque batch per panel, at most four shared forms and one shared material across stream churn',()=>{
 const geometries=new Set(),mats=new Set();
 for(const season of ['winter','summer']){
  const road=roadForSeason(season),terrain=terrainForSeason(season);
  for(let i=0;i<200;i++){
   const group=new T.Group(),m=addRoutePanel({index:i,season,group,road,terrain,point:worldPoint});
   if(!m){assert.equal(group.children.length,0);continue;}
   assert.equal(group.children.length,1);assert.equal(m.count,1);assert.ok(m.isInstancedMesh);
   geometries.add(m.geometry);mats.add(m.material);
   assert.equal(m.material.map.image.width,1024);assert.equal(m.material.map.image.height,256);assert.equal(m.material.transparent,false);
   assert.ok(m.geometry.index.count<=288);assert.ok(Number.isFinite(m.boundingSphere.radius));
   group.remove(m);m.dispose();
  }
 }
 assert.equal(geometries.size,4);assert.equal(mats.size,1);
});
