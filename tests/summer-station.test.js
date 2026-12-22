import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CHUNK,worldPoint} from '../src/road.js';
import {sampleSummerRoad as road,summerTerrain as terrain} from '../src/season.js';
import {summerLandscape,getSummerAssets} from '../src/summer-assets.js';
import {pondSite} from '../src/roadside-pond.js';
import {crossingSite} from '../src/summer-crossing.js';
import {planUtilityTile} from '../src/rural-utility-lines.js';
import {routePanelSite} from '../src/route-panels.js';
import {fieldForTile} from '../src/farmland.js';
import {createSummerChunk} from '../src/summer-map.js';
import {summerStationSite} from '../src/summer-station.js';

test('a sparse deterministic rural stop, away from farms, existing services, wires and the river',()=>{
 let picked=0,last=-1,occupied=new Set();
 for(const start of [0,1900000])for(let i=start;i<start+2900;i++){
   const a=summerStationSite(i);if(!a)continue;
   assert.deepEqual(summerStationSite(i),a);assert.ok(i-last>=14||!picked);last=i;picked++;
   const block=Math.floor(i/36);assert.ok(!occupied.has(block));occupied.add(block);
   assert.equal(crossingSite(i,road),null);assert.equal(pondSite(i,'summer',road,terrain),null);
   assert.equal(routePanelSite(i,'summer'),null);assert.equal(planUtilityTile(i,'summer',road).sections.length,0);
   assert.notEqual(fieldForTile(i,road,summerLandscape)?.side,1);
   for(let d=-26;d<=26;d++)assert.ok(summerLandscape(a.s+d,1).villageStrength<.72);
 }
 assert.ok(picked>=80&&picked<=160);assert.equal(summerStationSite(8).s,680);
 for(const i of [-50,-1,0,1,4,6,16,NaN])assert.equal(summerStationSite(i),null);
});
const V=(x,y,z)=>new T.Vector3(x,y,z);
const dispose=chunk=>{for(const n of chunk.children){if(n.isInstancedMesh)n.dispose();else if(n.isMesh)n.geometry.dispose();}};
test('actual station is a single disposable batched mesh; entrance is painted on the existing verge, never on a road',()=>{
 let material=null,apron=null;
 for(const i of [8,44,127])for(const mobile of [false,true]){
   const g=createSummerChunk(i,mobile,null),site=summerStationSite(i),m=g.getObjectByName('summer:rural-station');
   assert.ok(site&&m&&m.geometry.index.count/3<=1100);assert.ok(!m.castShadow&&m.receiveShadow);
   const p=m.geometry.getAttribute('position'),h=g.children[0].geometry.attributes.position;
   assert.ok(!m.geometry.groups.length);assert.equal(g.children.filter(a=>a.material.name==='summer:station-building').length,1);
   assert.equal(g.children[1].geometry.attributes.ndLot,undefined);assert.equal(g.children[0].geometry.attributes.ndLot,undefined);
   const terrainMesh=g.children[2],lot=terrainMesh.geometry.attributes.ndLot;
   assert.equal(lot.count,terrainMesh.geometry.attributes.position.count);assert.equal(lot.getX(0),0);assert.equal(lot.getY(0),-40);assert.equal(lot.getY(lot.count-1),40);
   if(material){assert.equal(material,m.material);assert.equal(apron,terrainMesh.material);}material=m.material;apron=terrainMesh.material;
   // Exactly the unchanged tessellated right edge of the road.
   for(let k=0;k<=40;k++){
     const s=i*CHUNK+k*2,sample=road(s);
     const [wx,wy,wz]=worldPoint(s,sample.width*.5,0,sample);
     assert.ok(Math.hypot(h.getX(k*15+14)-wx+road(i*CHUNK).x,h.getY(k*15+14)-wy,h.getZ(k*15+14)-wz-i*CHUNK)<.00001);
   }
   for(let j=0;j<p.count;j++){
     const wx=p.getX(j)+road(i*CHUNK).x,wz=p.getZ(j)-i*CHUNK;
     let s=-wz;
     // Solve the actual perpendicular offset in the moving road frame.
     for(let q=0;q<7;q++){const h=road(s),o=(wx-h.x)/Math.cos(h.heading);s=-wz-Math.sin(h.heading)*o;}
     assert.ok((wx-road(s).x)/Math.cos(road(s).heading)-road(s).width*.5>2.65);
   }
   let evicted=0;m.geometry.addEventListener('dispose',()=>evicted++);dispose(g);assert.equal(evicted,1);
 }
 const g=createSummerChunk(9,true,null);assert.ok(!g.getObjectByName('summer:rural-station'));assert.equal(g.children[2].geometry.attributes.ndLot,undefined);dispose(g);
});
test('both LODs leave the driveways, dispensers, canopy and kiosk clear of actual planted instances and houses, including adjacent tiles',()=>{
 const assets=getSummerAssets(),geo=new Set([...assets.birch,...assets.homes,assets.pine,assets.birchFar,assets.pineFar,assets.grass]),M=new T.Matrix4(),B=new T.Box3(),temp=new T.Matrix4();
 let inspected=0;
 for(const mobile of [false,true])for(const i of [8,44,127,157]){
   const site=summerStationSite(i),origin=worldPoint(site.s,site.offset,0,road(site.s));
   const inv=new T.Matrix4().makeRotationY(-site.heading).multiply(new T.Matrix4().makeTranslation(-origin[0],0,-origin[2]));
   const rects=[[-10.8,11.05,-12.5,12.5],[-10,-3.1,12.5,16],[-10,-3.1,-16,-12.5],[-12.4,-5.7,16,22.4],[-12.4,-5.7,-22.4,-16]];
   for(let j=i-1;j<=i+1;j++){
     const group=createSummerChunk(j,mobile,null),shift=new T.Matrix4().makeTranslation(road(j*CHUNK).x,0,-j*CHUNK),view=new T.Matrix4().multiplyMatrices(inv,shift);
     for(const m of group.children){
       if(!m.isInstancedMesh||(!geo.has(m.geometry)&&!m.name.startsWith('scenery:')))continue;
       if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
       for(let n=0;n<m.count;n++){
         m.getMatrixAt(n,M);B.copy(m.geometry.boundingBox).applyMatrix4(temp.multiplyMatrices(view,M));inspected++;
         for(const [x0,x1,z0,z1] of rects)assert.ok(B.max.x<x0||B.min.x>x1||B.max.z<z0||B.min.z>z1,`intrusion ${i}:${j}, ${m.name} #${n}`);
       }
     }
     dispose(group);
   }
 }
 assert.ok(inspected>1000);
});
