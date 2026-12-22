import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK} from '../src/road.js';
import {sampleSummerRoad as road,summerTerrain as terrain,terrainForSeason} from '../src/season.js';
import {summerLandscape} from '../src/summer-assets.js';
import {createSummerChunk} from '../src/summer-map.js';
import {stopSite} from '../src/route-stops.js';
import {pondSite} from '../src/roadside-pond.js';
import {fieldForTile,cultivated} from '../src/farmland.js';
import {crossingChannel,crossingSite,crossingTerrain,crossingDriveHeight} from '../src/summer-crossing.js';

test('rare summer crossings preserve existing road height, fields and route features',()=>{
 let count=0;
 for(let i=-1500;i<=1500;i++){
   const site=crossingSite(i,road);if(!site)continue;count++;
   assert.deepEqual(crossingSite(i,road),site);
   assert.equal(stopSite(i,'summer'),null);assert.equal(pondSite(i,'summer',road,terrain),null);
   const plot=fieldForTile(i,road,summerLandscape);
   for(let ds=-29;ds<=29;ds+=2){
     const s=site.s+ds,h=road(s);
     for(const o of [-h.width/2,-1,0,1,h.width/2])assert.equal(crossingTerrain(site,s,o,terrain,road),terrain(s,o));
     if(Math.abs(ds)<=site.half)assert.ok(h.y-site.level>1.0);
     for(let o=-97;o<=97;o+=4){
       if(crossingChannel(site,s,o)<1.43)assert.equal(cultivated(plot,s,o),0);
       for(const edge of [i*CHUNK,(i+1)*CHUNK])assert.equal(crossingTerrain(site,edge,o,terrain,road),terrain(edge,o));
     }
   }
 }
 assert.ok(count>=90&&count<110);
 const c=crossingSite(4,road);assert.ok(c.s>359&&c.s<361);
 const o=8,s=c.s+2;
 assert.ok(crossingDriveHeight(c,s,o,terrain,road)>=crossingTerrain(c,s,o,terrain,road));
 assert.equal(terrainForSeason('summer')(c.s,1),terrain(c.s,1));
});
test('two existing-style meshes span the channel horizontally under the unmodified paved ribbon',()=>{
 for(const mobile of [false,true]){
   const before=createSummerChunk(3,mobile),tile=createSummerChunk(4,mobile),after=createSummerChunk(5,mobile);
   const water=tile.getObjectByName('summer:stream'),deck=tile.getObjectByName('summer:concrete-bridge');
   assert.ok(water?.isMesh&&deck?.isMesh&&water.frustumCulled&&deck.frustumCulled);
   assert.ok(water.geometry.index.count/3+deck.geometry.index.count/3<1300);
   const data=water.geometry.getAttribute('position'),site=crossingSite(4,road);
   let min=Infinity,max=-Infinity;
   for(let i=0;i<data.count;i++){
     assert.ok(Math.abs(data.getY(i)-site.level)<1e-6);
     min=Math.min(min,data.getX(i));max=Math.max(max,data.getX(i));
   }
   assert.ok(min<-80&&max>80);
   for(const side of [1,2]){
     const p=before.children[side].geometry.getAttribute('position'),q=tile.children[side].geometry.getAttribute('position'),z=after.children[side].geometry.getAttribute('position');
     const cols=q.count/41;
     for(let j=0;j<cols;j++){
       assert.ok(Math.abs(p.getY(p.count-cols+j)-q.getY(j))<1e-6);
       assert.ok(Math.abs(q.getY(q.count-cols+j)-z.getY(j))<1e-6);
     }
   }
 }
});
