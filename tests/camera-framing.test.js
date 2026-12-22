import test from 'node:test';
import assert from 'node:assert/strict';
import {Object3D,PerspectiveCamera,Vector3} from 'three';
import {cabinSpec} from '../src/cabins.js';
import {makeChaseCamera} from '../src/chase-camera.js';
import {makeCockpitCamera} from '../src/cockpit-camera.js';
import {normalizePreferences,readPreferences,writePreferences} from '../src/preferences.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);

test('legacy preferences keep both standard cameras; new settings clamp, save and reset',()=>{
 let data=null;
 const storage={getItem:()=>data,setItem:(_,raw)=>{data=raw;}};
 assert.deepEqual(normalizePreferences({transmission:'manual'}),
  {...normalizePreferences(null),transmission:'manual',cockpitFov:100,chaseDistance:100});
 assert.equal(writePreferences(storage,{cockpitFov:111,chaseDistance:15}),true);
 let {cockpitFov,chaseDistance}=readPreferences(storage);
 assert.deepEqual([cockpitFov,chaseDistance],[100,80]);
 assert.equal(writePreferences(storage,{cockpitFov:85,chaseDistance:135}),true);
 ({cockpitFov,chaseDistance}=readPreferences(storage));
 assert.deepEqual([cockpitFov,chaseDistance],[85,135]);
 ({cockpitFov,chaseDistance}=normalizePreferences({cockpitFov:'85',chaseDistance:NaN}));
 assert.deepEqual([cockpitFov,chaseDistance],[100,100]);
});

test('both portrait and landscape cockpit adjustments only crop the original view in all five cars',()=>{
 const car=new Object3D(),target=new Vector3(),heading=new Vector3(0,0,-1);
 const follow=makeCockpitCamera();
 car.position.set(-11,1.3,36);car.rotation.set(.02,-.1,.04);
 for(const id of ['e34','priora','f90','jzx100','w212'])for(const aspect of [.56,1.8])for(const speed of [0,180]){
  const cfg=cabinSpec(id),cam=new PerspectiveCamera(cfg.view,aspect);
  const state={s:124.6,speed};
  const stock=follow(cam,target,cfg,car,heading,.025,state,.02,false,true);
  cam.fov=stock;cam.lookAt(target);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  const origin=cam.position.clone(),aim=target.clone(),base=cam.clone();
  const crop=follow(cam,target,cfg,car,heading,.025,state,.02,false,true,.85);
  close(crop,stock*.85);close(cam.position.distanceTo(origin),0);close(target.distanceTo(aim),0);
  cam.fov=crop;cam.updateProjectionMatrix();
  for(const x of [-1,1]) for(const y of [-1,1]){
   const inStock=new Vector3(x,y,.5).unproject(cam).project(base);
   assert.ok(Math.max(Math.abs(inStock.x),Math.abs(inStock.y))<1,id+' added rays outside stock coverage');
  }
 }
});

test('configured chase distance eases during a normal frame without changing height or lens',()=>{
 const cam=new PerspectiveCamera(55,1.8),target=new Vector3(),origin=new Vector3(),heading=new Vector3(0,0,-1);
 const follow=makeChaseCamera(),dt=1/60;
 close(follow(cam,target,origin,heading,0,0,dt,false,true),53);close(cam.position.z,6.85);
 close(follow(cam,target,origin,heading,0,0,dt,false,false,.8),53);
 assert.ok(cam.position.z<6.85&&cam.position.z>6.85*.8);
 for(let i=0;i<100;i++)follow(cam,target,origin,heading,0,0,dt,false,false,.8);
 close(cam.position.z,6.85*.8);close(cam.position.y,2.9*.6);
 close(follow(cam,target,origin,heading,0,0,dt,true,false,1.35),53);
 close(cam.position.z,6.85*1.35);close(cam.position.y,2.9);
 origin.z=1200;
 follow(cam,target,origin,heading,0,0,dt,false,false,1.35);
 close(cam.position.z-origin.z,6.85*1.35);
});

test('closest chase keeps the lower corners of a long sedan inside the image',()=>{
 const rover=new Vector3(),target=new Vector3(),heading=new Vector3(0,0,-1);
 const camera=new PerspectiveCamera(55,1.8),follow=makeChaseCamera(),body=new Object3D();
 for(const grade of [-.08,0,.08])for(const speed of [0,220])for(const roll of [-.11,.11]){
  body.rotation.set(grade*.48,0,roll,'YXZ');
  camera.fov=follow(camera,target,rover,heading,grade,speed,1/60,false,true,.8);
  camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  for(const x of [-1,1])for(const z of [-2.55,2.55]){
   const point=body.localToWorld(new Vector3(x,.28,z)).project(camera);
   assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y))<1,
    'bumper outside '+JSON.stringify({grade,speed,roll,point}));
  }
 }
});
