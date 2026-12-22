import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CHUNK,worldPoint} from '../src/road.js';
import {roadForSeason,terrainForSeason} from '../src/season.js';
import {stopSite} from '../src/route-stops.js';
import {crossingSite} from '../src/summer-crossing.js';
import {createSummerChunk} from '../src/summer-map.js';
import {getSummerAssets} from '../src/summer-assets.js';
import {utilitySection,planUtilityTile,utilityWirePoint,addRuralUtilityLines} from '../src/rural-utility-lines.js';

function setup(i,season){
 const road=roadForSeason(season),terrain=terrainForSeason(season),s0=i*CHUNK,ox=road(s0).x;
 const point=(s,o,y,h)=>{const a=worldPoint(s,o,y,h);return [a[0]-ox,a[1],a[2]+s0];};
 return {index:i,season,group:new T.Group(),road,terrain,point,origin:new T.Vector3(ox,0,-s0)};
}
const foot=(p,z)=>new T.Vector3(...z.point(p.s,p.offset,z.terrain(p.s,p.offset,z.road(p.s)),z.road(p.s)));
const head=(p,z,phase)=>foot(p,z).add(new T.Vector3(phase*.79*Math.cos(p.heading),p.height+(phase===0?.34:.015),-phase*.79*Math.sin(p.heading)));
const mid=(span,z,t,phase)=>utilityWirePoint(head(span.a,z,phase),head(span.b,z,phase),t,.57+.087*(phase+1)+.010*(span.b.s-span.a.s-32));

test('isolated fixed rural sections follow actual settlements and stay above the unmodified verge',()=>{
 for(const season of ['winter','summer']){
  const z=setup(0,season),road=z.road;let occupied=0,sections=0;
  for(let i=0;i<3200;i++){
   const section=utilitySection(i,season,road),plan=planUtilityTile(i,season,road);
   if(plan.spans.length)occupied++;
   if(!section)continue;sections++;
   assert.equal(section.site,stopSite(i,season).s);assert.deepEqual(section,utilitySection(i,season,road));
   if(season==='summer')for(let j=i-2;j<=i+2;j++){const c=crossingSite(j,road);if(c)assert.ok(Math.abs(c.s-section.site)>=124);}
   assert.equal(section.poles.length,6);
   for(let j=1;j<section.poles.length;j++){
    const a=section.poles[j-1],b=section.poles[j],sp={a,b};
    assert.ok(b.s-a.s>30&&b.s-a.s<42);assert.ok(a.offset<-(road(a.s).width*.5+3.44));
    for(const ph of [-1,0,1])for(let n=0;n<=8;n++){
     const t=n/8,s=a.s+(b.s-a.s)*t,h=road(s),p=mid(sp,z,t,ph).add(z.origin);
     const o=(p.x-h.x)*Math.cos(h.heading)-(p.z+s)*Math.sin(h.heading);
     assert.ok(o<-(h.width*.5+1.15),'wire should never lean over the lane');
     assert.ok(p.y-h.y-z.terrain(s,o,h)>4.4,'sag clearance');
    }
   }
  }
  assert.ok(sections>95&&sections<205);assert.ok(occupied<900&&occupied>330);
 }
});
test('four ring vertices of all three conductors coincide across real generated tile seams, even far from zero',()=>{
 for(const season of ['winter','summer'])for(const start of [0,1900,111000,1900000]){
  let matched=0;
  for(let i=start;i<start+65&&matched<3;i++){
   const zl=setup(i,season),zr=setup(i+1,season),span=planUtilityTile(i,season,zl.road).spans.find(v=>v.t1<1);
   if(!span)continue;
   const right=planUtilityTile(i+1,season,zr.road).spans.find(v=>v.a.s===span.a.s);
   assert.ok(right);assert.equal(right.t0,span.t1);
   const get=(z,ph)=>{
    const mesh=addRuralUtilityLines(z),pos=mesh.geometry.getAttribute('position'),center=mid(span,z,span.t1,ph);
    const v=new T.Vector3(),near=[],direction=head(span.b,z,ph).sub(head(span.a,z,ph));
    direction.y-=4*(.57+.087*(ph+1)+.010*(span.b.s-span.a.s-32))*(1-2*span.t1);
    direction.normalize();
    for(let k=0;k<pos.count;k++){v.fromBufferAttribute(pos,k).sub(center);
      if(Math.abs(v.length()-.025)<.00001&&Math.abs(v.dot(direction))<.00001)near.push(v.clone().add(center).add(z.origin));}
    mesh.geometry.dispose();return near;
   };
   for(const ph of [-1,0,1]){
    const a=get(zl,ph),b=get(zr,ph);assert.equal(a.length,4);assert.equal(b.length,4);
    assert.ok(a.every(p=>b.some(q=>p.distanceTo(q)<.000015)));
   }
   matched++;
  }
  assert.ok(matched>=2);
 }
});
test('shared material, one retireable geometry per active tile; trim crowns only and preserve instance tints',()=>{
 const z=setup(0,'winter'),p=planUtilityTile(0,'winter',z.road).poles[0];
 const tree=new T.BoxGeometry(1,8,1),mesh=new T.InstancedMesh(tree,new T.MeshBasicMaterial(),2),A=foot(p,z);
 const m=new T.Matrix4();mesh.setMatrixAt(0,m.makeTranslation(A.x,A.y+4,A.z));
 mesh.setMatrixAt(1,m.makeTranslation(A.x-42,A.y+4,A.z));
 mesh.setColorAt(0,new T.Color(0xff0000));mesh.setColorAt(1,new T.Color(0x00ff00));z.group.add(mesh);
 const m0=addRuralUtilityLines({...z,trees:[tree]});assert.equal(m0.userData.utility.treesCut,1);assert.equal(mesh.count,1);
 const tint=new T.Color();mesh.getColorAt(0,tint);assert.equal(tint.getHex(),0x00ff00);
 const m1=addRuralUtilityLines(setup(1,'winter'));assert.equal(m0.material,m1.material);assert.notEqual(m0.geometry,m1.geometry);
 let retired=0;m0.geometry.addEventListener('dispose',()=>retired++);m0.geometry.dispose();assert.equal(retired,1);
 for(const season of ['summer','winter'])for(let i=-1;i<200;i++){
  const mesh=addRuralUtilityLines(setup(i,season));if(!mesh)continue;
  assert.ok(mesh.geometry.index.count/3<=1550);assert.ok(!mesh.castShadow&&mesh.frustumCulled&&!mesh.material.transparent);
  mesh.geometry.dispose();
 }
});
test('real summer village meshes stay clear of pole shafts and sagging spans on both LODs',()=>{
 const assets=getSummerAssets(),bounds=new T.Box3(),matrix=new T.Matrix4();
 for(const mobile of [false,true])for(const i of [0,1,22,23,24]){
  const z=setup(i,'summer'),plan=planUtilityTile(i,'summer',z.road);
  const chunk=createSummerChunk(i,mobile,null);
  for(const item of chunk.children){
   if(!item.isInstancedMesh||!assets.homes.includes(item.geometry))continue;
   item.geometry.computeBoundingBox();
   for(let ii=0;ii<item.count;ii++){
    item.getMatrixAt(ii,matrix);bounds.copy(item.geometry.boundingBox).applyMatrix4(matrix).expandByScalar(.13);
    for(const p of plan.poles)for(let y=0;y<8;y+=.25){
     const center=foot(p,z);center.y+=y;assert.ok(!bounds.containsPoint(center),'mast in house');
    }
    for(const sp of plan.spans)for(const ph of [-1,0,1])for(let n=0;n<=12;n++){
     assert.ok(!bounds.containsPoint(mid(sp,z,sp.t0+(sp.t1-sp.t0)*n/12,ph)),'wire intersects house');
    }
   }
  }
  for(const item of chunk.children){if(item.isInstancedMesh)item.dispose();else if(item.isMesh)item.geometry.dispose();}
 }
});
