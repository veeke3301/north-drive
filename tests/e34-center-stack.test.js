import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BoxGeometry,Mesh,MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {CABINS} from '../src/cabins.js';
import {makeE34Fascia} from '../src/e34-center-stack.js';
test('E34 fascia has recessed air channels, three-dimensional controls, and no new glass/lever obstruction',()=>{
 const old=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>new Proxy({}, {get(){return ()=>{};}})})};
 try{
   const block=(w,h,d,x,y,z,mat)=>{const a=new Mesh(new BoxGeometry(w,h,d),mat);a.position.set(x,y,z);return a;};
   const g=makeE34Fascia(CABINS.e34,{leather:new MeshStandardMaterial()},{block});
   g.updateMatrixWorld(true);
   const v=(x,y,z)=>new Vector3(x,y,z),axis=v(0,0,-1).transformDirection(g.matrixWorld);
   function depth(group,x,y){
     const root=g.getObjectByName(group),ray=new Raycaster(g.localToWorld(v(x,y,.30)),axis);
     const visible=ray.intersectObject(root,true).find(hit=>!hit.object.material.transparent);
     assert.ok(visible);return g.worldToLocal(visible.point).z;
   }
   assert.ok(depth('e34-vent-plenum',-.10,-.035)>depth('e34-vent-plenum',-.10,-.040)+.008,'Blade has physical depth');
   assert.ok(depth('e34-period-radio',.084,-.110)>depth('e34-period-radio',.088,-.100)+.004,'Key is proud of the unlit inset');
   assert.ok(depth('e34-hvac-face',.100,-.194)>depth('e34-hvac-face',.135,-.19)+.011,'Knob depth is real');
   let tris=0;const mats=new Set();g.traverse(n=>{if(n.isMesh){tris+=n.geometry.index.count/3;mats.add(n.material);}});
   assert.ok(tris<=3600&&mats.size<=5);
   const bounds=new Box3().setFromObject(g);
   assert.ok(bounds.max.y<1.005&&bounds.min.x>-.214&&bounds.max.x<.164&&bounds.max.z<-.53);
   assert.ok(g.rotation.y<-.12,'Face turned towards the left driving seat');
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
