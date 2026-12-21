import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera} from 'three';
import {makeChaseCamera} from '../src/chase-camera.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const h=(yaw)=>new Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
const radial=Math.hypot(6.85,.39);
test('chase rig holds its radius through acceleration, braking, reverse, rebasing and teleport',()=>{
 for(const hz of [15,30,60,120]){
   const camera=new PerspectiveCamera(),target=new Vector3(),p=new Vector3(),follow=makeChaseCamera();
   let peakZoom=0;
   for(let i=0;i<240;i++){
     const v=i<45?0:i<100?(i-45)*1.6:i<140?65:i<180?18:-11;
     p.z-=v/hz;if(i===62)p.z+=64;if(i===174){p.z=5000;p.x=-1400;}
     const f=follow(camera,target,p,h(0),.02,Math.abs(v)*3.6,1/hz,false,i===0);
     close(camera.position.x-p.x,.39);close(camera.position.z-p.z,6.85);
     close(target.z-p.z,-15.2);close(target.x-p.x,0);assert.ok(camera.position.y>=2.8999&&camera.position.y<=3.3201);
     peakZoom=Math.max(peakZoom,f-53);
   }
   assert.ok(peakZoom<=2&&peakZoom>1.8);
 }
});
test('heading smoothing is bounded across wraps and does not rotate through the car',()=>{
 const camera=new PerspectiveCamera(),target=new Vector3(),p=new Vector3(),follow=makeChaseCamera();
 for(const [i,yaw] of [3.13,-3.13,-2.8,-1.7,-.32,.9,2.1,3.12,-3.12].entries()){
   const heading=h(yaw);follow(camera,target,p,heading,0,110,1/60,false,i===0);
   close(Math.hypot(camera.position.x,camera.position.z),radial);
   close(Math.hypot(target.x,target.z),15.2);
   const cos=(target.x*heading.x+target.z*heading.z)/15.2;
   assert.ok(cos>=Math.cos(Math.PI/12)-1e-7,'lag remains within 15 degrees');
   assert.ok(camera.position.dot(heading)<-6.46,'camera stays behind the car');
 }
});
test('reduced motion is not a speed zoom or height lift; reset restores correct view',()=>{
 const camera=new PerspectiveCamera(65,.65),target=new Vector3(),p=new Vector3(),follow=makeChaseCamera();
 for(const speed of [0,240,45]){
   close(follow(camera,target,p,h(.24),-.04,speed,.02,true,true),76);
   close(camera.position.y,2.9);close(target.y,.77);
 }
});
