import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {verifySharedW212} from '../src/w212-cabin-geometry.js';

test('W212 cabin donor is five draw calls, self-contained, correctly plumbed and size-bounded', async()=>{
 const bytes=await readFile(new URL('../src/assets/w212-shared-cabin-peter.glb',import.meta.url));
 const raw=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
 assert.ok(bytes.length<600000);
 const tris=verifySharedW212(raw);
 assert.ok(tris>20000&&tris<30000);
 const headerSize=bytes.readUInt32LE(12);
 const json=JSON.parse(bytes.subarray(20,20+headerSize).toString('utf8'));
 assert.equal(json.meshes.length,5);
 assert.equal(json.images?.length??0,0);
 assert.ok(json.nodes.every(n=>!(/gear|steering|gauge|disk|bonnet|logo/i.test(n.name))));
 const areas=json.meshes.flatMap(m=>m.primitives.map(p=>json.accessors[p.attributes.POSITION]));
 for(const part of areas){
   assert.ok(part.min.every(Number.isFinite)&&part.max.every(Number.isFinite));
   assert.ok(part.min[0]>=-.98&&part.max[0]<=.98,'The parts fit within the cabin width');
   assert.ok(part.min[1]>=.3&&part.max[1]<=1.5,'The parts fit within the cabin height');
   assert.ok(part.min[2]>=-1.42&&part.max[2]<=1.57,'The parts fit within the existing closure');
 }
 assert.throws(()=>verifySharedW212(raw.slice(0,800)),/Invalid/);
 const bad=raw.slice(0);new DataView(bad).setUint32(16,123);assert.throws(()=>verifySharedW212(bad),/Invalid/);
});

test('W212 adopted panels keep front and side windows clear and cover structural joints',async()=>{
 const {Raycaster,Vector3}=await import('three');
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const {makeCabin}=await import('../src/cabins.js');
 const file=await readFile(new URL('../src/assets/w212-shared-cabin-peter.glb',import.meta.url));
 const raw=file.buffer.slice(file.byteOffset,file.byteOffset+file.length);
 const {scene}=await new GLTFLoader().parseAsync(raw,'');
 const oldDocument=globalThis.document;
 const ctx=new Proxy({}, {get(_,key){
   if(key==='createImageData')return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
   if(['createLinearGradient','createRadialGradient'].includes(key))return ()=>({addColorStop(){}});
   return ()=>{};
 }});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
   const {cabin,cfg,selectSharedTrim}=makeCabin('w212');
   const stock=cabin.children.slice(0,-5);
   assert.equal(selectSharedTrim(scene),true);
   assert.ok(stock.every(part=>!part.visible));
   for(const part of stock)cabin.remove(part);
   cabin.updateMatrixWorld(true);
   for(const bob of [-.02,0,.02]){
     const eye=new Vector3(cfg.driverX,cfg.eyeY+bob,cfg.eyeZ);
     const seesThrough=xyz=>!new Raycaster(eye,new Vector3(...xyz).sub(eye).normalize(),.045,5.6)
       .intersectObject(cabin,true).length;
     for(const x of [-.78,-.60,-.30,0,.30,.60,.78]){
       for(const y of [.72,.85,.96,1.02]){
         assert.ok(!seesThrough([x,y,-1.34]),'Visible gap in fascia at '+[x,y]);
       }
       if(Math.abs(x)<.31)assert.ok(seesThrough([x,cfg.eyeY+.025,-1.34]),'Obstructed windscreen at '+x);
     }
     for(const sign of [-1,1]){
       assert.ok(seesThrough([sign*cfg.width,cfg.dashY+.235,.04]),'Obstructed side window');
       for(let i=0;i<15;i++)for(let j=0;j<12;j++){
         const xyz=[sign*(cfg.width-.005),cfg.dashY-.33+(j+.5)/12*.365,cfg.dashZ-.13+(i+.5)/15*.36];
         assert.ok(!seesThrough(xyz),'Visible gap in side joint at '+xyz);
       }
     }
   }
 }finally{
   delete globalThis.document;
   if(oldDocument!==undefined)globalThis.document=oldDocument;
 }
});

test('W212 cabin preference is safe, backwards compatible and never leaks to another car',async()=>{
 const {GARAGE_KEY,normalizeGarage,readGarage,selectedCabin,writeGarage}=await import('../src/garage.js');
 const saved=new Map(),storage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
 assert.equal(selectedCabin(readGarage(storage),'w212'),'studio');
 assert.equal(writeGarage(storage,{vehicle:'w212',w212Cabin:'peter'}),true);
 assert.equal(JSON.parse(saved.get(GARAGE_KEY)).w212Cabin,'peter');
 const choice=readGarage(storage);
 assert.equal(selectedCabin(choice),'peter');
 for(const id of ['e34','priora','f90','jzx100'])assert.equal(selectedCabin(choice,id),'studio');
 assert.equal(writeGarage(storage,{...choice,vehicle:'e34'}),true);
 assert.equal(selectedCabin(readGarage(storage),'w212'),'peter');
 assert.equal(selectedCabin(normalizeGarage({...choice,w212Cabin:'<invalid>'}),'w212'),'studio');
 assert.equal(selectedCabin(normalizeGarage(Object.create({w212Cabin:'peter'})),'w212'),'studio');
 assert.equal(writeGarage(storage,{...choice,w212Cabin:'studio'}),true);
 assert.equal(Object.hasOwn(JSON.parse(saved.get(GARAGE_KEY)),'w212Cabin'),false);
});
