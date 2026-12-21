import test from 'node:test';
import assert from 'node:assert/strict';
import {Object3D,PerspectiveCamera,Vector3} from 'three';
import {cabinSpec} from '../src/cabins.js';
import {makeCockpitCamera} from '../src/cockpit-camera.js';

const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

test('cockpit eyes stay at each seat even during travel, body rotation and origin rebase',()=>{
 for(const id of ['e34','jzx100']){
   const cfg=cabinSpec(id),car=new Object3D(),cam=new PerspectiveCamera(cfg.view,1.8);
   const target=vec(),heading=vec(0,0,-1),follow=makeCockpitCamera();
   for(let i=0;i<32;i++){
     car.position.set(i*2.7,i*.01,i*2.6-(i>13?5000:0));
     car.rotation.set(i*.006,i*.03,i*.003);
     const fov=follow(cam,target,cfg,car,heading,.067,{s:i*4.4,speed:138},1/40,true,i===0);
     const local=car.worldToLocal(cam.position.clone());
     close(local.x,cfg.driverX);close(local.y,cfg.eyeY);close(local.z,cfg.eyeZ);
     assert.equal(fov,cfg.view);
   }
 }
});

test('cockpit heading smooths the angle, unaffected by world translation or teleport',()=>{
 const cfg=cabinSpec('e34'),car=new Object3D(),cam=new PerspectiveCamera(cfg.view,1.8);
 const target=vec(),follow=makeCockpitCamera(),state={s:0,speed:0};
 follow(cam,target,cfg,car,vec(0,0,-1),0,state,1/60,false,true);
 const initial=target.clone().sub(cam.position).normalize();
 car.position.set(-80,15,840);
 follow(cam,target,cfg,car,vec(0,0,-1),0,state,1/60,false,false);
 const translated=target.clone().sub(cam.position).normalize();
 close(translated.distanceTo(initial),0);
 follow(cam,target,cfg,car,vec(-1,0,0),0,state,1/60,false,false);
 const turned=target.clone().sub(cam.position).normalize();
 assert.ok(turned.x<-.15&&turned.z<-.8,'short turn is smoothed, not sprung or stopped');
 follow(cam,target,cfg,car,vec(-1,0,0),0,state,1/60,false,true);
 const reset=target.clone().sub(cam.position).normalize();
 assert.ok(reset.x<-.99&&Math.abs(reset.z)<1e-8,'camera swap resets the old direction');
});

test('FOV eases with speed; reduced motion avoids bob and speed lens movement',()=>{
 const cfg=cabinSpec('e34'),car=new Object3D(),cam=new PerspectiveCamera(cfg.view,1.8);
 const target=vec(),heading=vec(0,0,-1),follow=makeCockpitCamera(),state={s:.6,speed:145};
 const first=follow(cam,target,cfg,car,heading,0,state,.02,false,false);
 assert.ok(first>cfg.view&&first<cfg.view+2);
 assert.ok(Math.abs(cam.position.y-cfg.eyeY)>.019&&Math.abs(cam.position.y-cfg.eyeY)<.022);
 cam.fov=first;
 const next=follow(cam,target,cfg,car,heading,0,state,.02,false,false);
 assert.ok(next>first&&next<cfg.view+state.speed*.042);
 assert.equal(follow(cam,target,cfg,car,heading,0,state,.02,true,false),cfg.view);
 assert.equal(cam.position.y,cfg.eyeY);
});
