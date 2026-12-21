import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {CABINS,makeCabin} from '../src/cabins.js';

// The only DOM dependency in the geometry factory is painting the gauge and
// trim textures onto canvas. Raycast the actual built Three meshes in Node.
function stubCanvas(){
 const context=new Proxy({}, {get(_target,key){
   if(key==='createImageData') return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
   if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
   return ()=>{};
 }});
 return {getContext:()=>context};
}
test('all five cockpit shells hide the road through the dash, pillars and sills, not through the windows',()=>{
 const oldDocument=globalThis.document;
 globalThis.document={createElement:stubCanvas};
 try{
   for(const [id,c] of Object.entries(CABINS)){
     const {cabin}=makeCabin(id);cabin.updateMatrixWorld(true);
     for(const bob of [-.021,0,.021]){
       const eye=new Vector3(c.driverX,c.eyeY+bob,c.eyeZ);
       const hits=point=>new Raycaster(eye,new Vector3(...point).sub(eye).normalize(),.045,5.6)
         .intersectObject(cabin,true).length>0;
       for(const s of [-1,1]){
         for(let i=0;i<15;i++)for(let j=0;j<12;j++){
           const p=[s*(c.width-.005),c.dashY-.33+(j+.5)/12*.365,c.dashZ-.13+(i+.5)/15*.36];
           assert.ok(hits(p),id+' leaks through front door joint '+p);
         }
         for(let j=0;j<7;j++){
           const p=[s*(c.width-.005),.51,c.dashZ+.035+(j+.5)/7*1.35];
           assert.ok(hits(p),id+' leaks through the sill '+p);
         }
         for(const z of [.70,.94,1.20]){
           const p=[s*(c.width-.01),c.dashY-.08,z];
           assert.ok(hits(p),id+' leaks through the rear quarter '+p);
         }
         const side=[s*c.width,c.dashY+.235,.04];
         assert.ok(!hits(side),id+' blocks the side window '+side);
       }
       for(const x of [-.24,0,.24]){
         assert.ok(!hits([x,c.eyeY+.025,-1.34]),id+' blocks central windshield '+x);
         assert.ok(hits([x,c.dashY-.105,c.dashZ-.45]),id+' leaks beneath the hood '+x);
         assert.ok(hits([x,.65,1.38]),id+' leaks beneath the rear shelf '+x);
       }
     }
   }
 }finally{
   delete globalThis.document;
   if(oldDocument!==undefined)globalThis.document=oldDocument;
 }
});
