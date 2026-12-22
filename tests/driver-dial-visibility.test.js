import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Box3,Raycaster} from 'three';
import {CABINS,makeCabin} from '../src/cabins.js';

// Actual triangles and gauge outlines, measured from the unmodified stock
// eye. A sector already hidden behind the steering wheel is not counted.
test('upper sleeve stays below the primary instrument openings at full steering lock',()=>{
 const old=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{
   get(_t,k){if(k==='createImageData') return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
   if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});return ()=>{};}
 })})};
 try{
   for(const id of ['e34','jzx100']){
     const cfg=CABINS[id],{cabin,rotor,driver}=makeCabin(id),eye=new Vector3(cfg.driverX,cfg.eyeY,cfg.eyeZ);
     const dial=cabin.getObjectByName(id+'-live-analog-face');cabin.updateMatrixWorld(true);
     const box=new Box3().setFromObject(dial),pt=new Vector3(),ray=new Raycaster(eye,new Vector3(),.001,2);
     for(const a of [-1.52,0,1.52]){
       rotor.rotation.z=a;driver.update({time:10,gear:1,driftBlend:0},a,.02,true);cabin.updateMatrixWorld(true);
       driver.root.traverse(n=>{if(n.name==='driver-sleeve')n.geometry.computeBoundingSphere();});
       let available=0,covered=0,sleeve=0;
       for(let j=1;j<16;j++)for(let i=1;i<40;i++){
         pt.set(box.min.x+(box.max.x-box.min.x)*i/40,box.min.y+(box.max.y-box.min.y)*j/16,(box.max.z+box.min.z)*.5);
         ray.ray.direction.copy(pt).sub(eye).normalize();
         const face=ray.intersectObject(dial)[0],wheel=ray.intersectObject(rotor)[0];if(!face||wheel&&wheel.distance<face.distance)continue;
         available++;
         const arm=ray.intersectObject(driver.root)[0];if(arm&&arm.distance<face.distance){covered++;if(arm.object.name==='driver-sleeve')sleeve++;}
       }
       assert.ok(available>=250);
       assert.equal(sleeve,0,id+' upper sleeve over dial at '+a);
       assert.ok(a===0?covered===0:covered/available<.08,id+' hand occludes '+covered+'/'+available+' rays at '+a);
     }
   }
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
