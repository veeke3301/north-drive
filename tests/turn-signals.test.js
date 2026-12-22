import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {makeGarageModel} from '../src/garage-models.js';
import {decodeJzxBody} from '../src/licensed-jzx-decode.js';
import {bindJzxSignalLenses} from '../src/jzx-signal-lenses.js';
import {SIGNAL_KEYS,applyTurnSignals,readTurnSignals,toggleTurnSignal,turnSignalMask} from '../src/turn-signals.js';

test('physical punctuation controls deliberate state, manual cancellation and a shared blink phase',()=>{
 assert.deepEqual(SIGNAL_KEYS,{BracketLeft:'left',BracketRight:'right',Backslash:'hazard'});
 assert.equal(toggleTurnSignal('off','left'),'left');
 assert.equal(toggleTurnSignal('left','right'),'right');
 assert.equal(toggleTurnSignal('right','right'),'off');
 assert.equal(toggleTurnSignal('left','hazard'),'hazard');
 assert.equal(toggleTurnSignal('hazard','left'),'left');
 assert.equal(toggleTurnSignal('hazard','hazard'),'off');
 for(const [mode,mask] of [['left',1],['right',2],['hazard',3],['off',0]]){
   for(const at of [0,.28,.81,4.90])assert.equal(turnSignalMask(mode,at),mask);
   for(const at of [.4,.79,1.30,NaN])assert.equal(turnSignalMask(mode,at),0);
 }
});
test('all stock cars have physically visible front/rear signal sections on the correct side',()=>{
 const ray=new Raycaster(),a=new Vector3(),b=new Vector3(),c=new Vector3(),point=new Vector3(),origin=new Vector3(),dir=new Vector3();
 for(const id of ['e34','priora','f90','jzx100','w212']){
   const model=makeGarageModel(id),[pair]=model.signalLenses;
   const ordinary=[...model.lamps,model.tail],values=ordinary.map(m=>m.emissiveIntensity);
   model.car.updateMatrixWorld(true);
   for(const side of ['left','right']){
     const hits={front:0,rear:0},sign=side==='left'?-1:1;
     model.car.traverse(mesh=>{
       if(!mesh.isMesh||mesh.material!==pair[side])return;
       const p=mesh.geometry.getAttribute('position');
       for(let i=0;i<p.count;i+=3){
         point.copy(a.fromBufferAttribute(p,i)).add(b.fromBufferAttribute(p,i+1)).add(c.fromBufferAttribute(p,i+2)).multiplyScalar(1/3);
         assert.ok(Math.abs(point.x)>.2,'Lens crossed the centre: '+id);
         if(point.x*sign<0)continue;
         const end=point.z<-1.25?'front':point.z>1.25?'rear':null;
         if(!end||hits[end])continue;
         origin.set(point.x,point.y+1,point.z+(end==='front'?-4:4));
         ray.set(origin,dir.copy(point).sub(origin).normalize());
         if(ray.intersectObject(model.car,true)[0]?.object.material===pair[side])hits[end]++;
       }
     });
     assert.deepEqual(hits,{front:1,rear:1},id+' '+side);
   }
   applyTurnSignals(model.signalLenses,1);
   assert.deepEqual(readTurnSignals(pair),[3.5,0]);
   applyTurnSignals(model.signalLenses,2);
   assert.deepEqual(readTurnSignals(pair),[0,3.5]);
   applyTurnSignals(model.signalLenses,3);
   assert.deepEqual(readTurnSignals(pair),[3.5,3.5]);
   applyTurnSignals(model.signalLenses,0);
   assert.deepEqual(readTurnSignals(pair),[0,0]);
   assert.deepEqual(ordinary.map(m=>m.emissiveIntensity),values,id+' lamp contamination');
 }
});
test('optional Toyota splits the actual front and rear lenses without losing triangles or flashing central sections',async()=>{
 const b=await readFile(new URL('../src/assets/jzx100-own-guest.glb',import.meta.url));
 const bytes=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),n=b.readUInt32LE(12);
 const header=JSON.parse(b.subarray(20,20+n));
 const all=Object.fromEntries(header.materials.map(({name})=>[name,new MeshStandardMaterial()]));
 const body=decodeJzxBody(bytes,all),indicesByMaterial=Object.fromEntries(body.children.map(m=>[m.name,[...m.geometry.index.array]]));
 const pairs=bindJzxSignalLenses(body);
 assert.equal(pairs.length,2);
 for(const mesh of body.children){
   const {name,geometry}=mesh;
   assert.deepEqual([...geometry.index.array].sort((a,b)=>a-b),indicesByMaterial[name].sort((a,b)=>a-b));
   if(!['amber','silver'].includes(name)){assert.equal(mesh.material,all[name]);continue;}
   const rear=name==='silver',groups=geometry.groups,verts=geometry.getAttribute('position'),index=geometry.index.array;
   assert.equal(groups.some(g=>!g.materialIndex),rear);
   for(const group of groups){
     if(!group.materialIndex){assert.equal(mesh.material[0],all.silver);continue;}
     for(const i of index.slice(group.start,group.start+group.count))assert.ok((group.materialIndex===1?-1:1)*verts.getX(i)>(rear?.62:.5));
   }
 }
 applyTurnSignals(pairs,3);
 assert.ok(pairs.every(x=>x.left.emissiveIntensity>0&&x.left.emissiveIntensity===x.right.emissiveIntensity));
 assert.equal(all.amber.emissiveIntensity,1);assert.equal(all.silver.emissive.getHex(),0);
});
