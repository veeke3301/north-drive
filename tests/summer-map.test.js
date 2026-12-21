import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleRoad,terrainElevation,worldPoint} from '../src/road.js';
import {SEASON_KEY,normalizeSeason,readSeason,writeSeason,summerTerrain,roadForSeason,terrainForSeason} from '../src/season.js';
import {createCar,stepCar} from '../src/physics.js';

test('route preference persists; winter is the exact original path and power model',()=>{
 const state=new Map(),storage={getItem:k=>state.get(k),setItem:(k,v)=>state.set(k,v)};
 assert.equal(readSeason(storage),'winter');
 assert.equal(writeSeason(storage,'summer'),true);
 assert.equal(state.get(SEASON_KEY),'summer');
 assert.equal(readSeason(storage),'summer');
 assert.equal(normalizeSeason('__proto__'),'winter');
 const blocked={getItem(){throw Error('disabled')},setItem(){throw Error('disabled')}};
 assert.equal(readSeason(blocked),'winter');assert.equal(writeSeason(blocked,'winter'),false);
 assert.equal(roadForSeason('winter'),sampleRoad);
 assert.equal(terrainForSeason('winter'),terrainElevation);
});
test('summer road is a different continuous route, with smooth shoulders and dry tarmac',()=>{
 const road=roadForSeason('summer');
 assert.notEqual(sampleRoad(63).x,road(63).x);
 for(const s of [-80,0,80,160,1e9]){
   const h=road(s);
   assert.equal(h.surface,'asphalt');assert.equal(h.ice,0);assert.equal(h.snow,0);
   assert.ok(h.grip>.8);
   assert.ok(Number.isFinite(h.curve) && Number.isFinite(h.grade));
   const a=worldPoint(s-.001,11,summerTerrain(s-.001,11),road(s-.001));
   const b=worldPoint(s+.001,11,summerTerrain(s+.001,11),road(s+.001));
   assert.ok(Math.hypot(...a.map((x,i)=>x-b[i]))<.01);
 }
});
test('summer acceleration, grass runoff and winter snow runoff remain physical',()=>{
 const summer=roadForSeason('summer'),winter=roadForSeason('winter'),a=createCar(),b=createCar();
 for(let i=0;i<240;i++){
   stepCar(a,{throttle:1},1/120,summer(a.s));
   stepCar(b,{throttle:1},1/120,winter(b.s));
 }
 assert.ok(a.speed>b.speed);
 assert.equal(a.surface,'asphalt');
 a.offset=8;b.offset=8;
 stepCar(a,{throttle:1},1/120,summer(a.s));stepCar(b,{throttle:1},1/120,winter(b.s));
 assert.equal(a.surface,'grass');assert.equal(b.surface,'snow');
});
test('adjacent summer chunks have continuous road, terrain and endpoint normals',async()=>{
 const {createSummerChunk}=await import('../src/summer-map.js');
 const road=roadForSeason('summer'),a=createSummerChunk(0,true),b=createSummerChunk(1,true);
 const shiftX=road(80).x-road(0).x;
 for(let mesh=0;mesh<3;mesh++){
   const ag=a.children[mesh].geometry,bg=b.children[mesh].geometry;
   const ap=ag.getAttribute('position'),bp=bg.getAttribute('position');
   const an=ag.getAttribute('normal'),bn=bg.getAttribute('normal');
   const columns=ap.count/41;
   for(let j=0;j<columns;j++){
     const aend=ap.count-columns+j;
     assert.ok(Math.hypot(ap.getX(aend)-bp.getX(j)-shiftX,ap.getY(aend)-bp.getY(j),
      ap.getZ(aend)-bp.getZ(j)+80)<.00001);
     assert.ok(Math.hypot(an.getX(aend)-bn.getX(j),an.getY(aend)-bn.getY(j),an.getZ(aend)-bn.getZ(j))<.00001);
   }
 }
});
