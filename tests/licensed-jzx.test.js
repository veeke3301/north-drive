import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Box3,MeshStandardMaterial,Vector3} from 'three';
import {decodeJzxBody} from '../src/licensed-jzx-decode.js';
const source=new URL('../src/assets/jzx100-own-guest.glb',import.meta.url);
test('optional CC-BY JZX100 has verified provenance, bounded size, working material slots and aligned body',async()=>{
 const b=await readFile(source);
 assert.equal(createHash('sha256').update(b).digest('hex'),'efd5b5e03d23e2e339c7a0737d243816aa3bc3f8bd391e29d01810756f5b71d1');
 const buffer=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
 assert.equal(g.asset.extras.author,'own.guest (https://sketchfab.com/own.guest)');
 assert.match(g.asset.extras.license,/CC-BY-4.0/);assert.match(g.asset.extras.source,/383483429d0e43378b7e049804b08fc4/);
 const palette=Object.fromEntries(g.materials.map(m=>[m.name,new MeshStandardMaterial()]));
 const scene=decodeJzxBody(buffer,palette),bounds=new Box3().setFromObject(scene,true),size=bounds.getSize(new Vector3());
 assert.equal(scene.children.length,Object.keys(palette).length);
 assert.ok(Math.abs(size.z-4.76)<.002 && Math.abs(bounds.max.y-1.40)<.002);
 assert.ok(size.x>1.755 && size.x<2.1,'width includes mirrors');
 const faces=scene.children.reduce((sum,m)=>sum+m.geometry.index.count/3,0);
 assert.equal(faces,12065);assert.ok(b.byteLength<320000);
 for(const k of ['paint','headlights','taillights','glass'])assert.equal(scene.getObjectByName(k).material,palette[k]);
 assert.throws(()=>decodeJzxBody(new ArrayBuffer(16),palette));
 const corrupted=buffer.slice(0);new DataView(corrupted).setUint32(16,123,true);assert.throws(()=>decodeJzxBody(corrupted,palette));
 for(const m of scene.children){m.geometry.dispose();m.material.dispose();}
});
