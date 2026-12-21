import test from 'node:test';
import assert from 'node:assert/strict';
import {Object3D,PerspectiveCamera,Vector3} from 'three';
import {cabinSpec} from '../src/cabins.js';
import {makeCockpitCamera} from '../src/cockpit-camera.js';

test('F90 raised eye stays centered on the same seat through gears, lean and rebase, with unchanged lens',()=>{
 const cfg=cabinSpec('f90');
 assert.equal(cfg.eyeY,1.346);
 assert.equal(cfg.view,65);
 assert.ok(cfg.roofY-cfg.eyeY>.15);
 const car=new Object3D(),cam=new PerspectiveCamera(65,1.8),target=new Vector3(),heading=new Vector3(.26,0,-1).normalize();
 const follow=makeCockpitCamera();
 for(const aspect of [1.8,.53])for(const gear of [-1,0,1,2,3,4,5,6,7,8])for(const roll of [-.085,0,.085]){
  car.position.set(412,.9,gear%2?70:-970);
  car.rotation.set(.023,-.15,roll,'YXZ');
  cam.aspect=aspect;
  const fov=follow(cam,target,cfg,car,heading,.041,{s:198,gear,speed:64},1/60,true,true);
  assert.equal(fov,aspect<1?79:65);
  const local=car.worldToLocal(cam.position.clone());
  assert.ok(local.distanceTo(new Vector3(cfg.driverX,1.346,cfg.eyeZ))<1e-10);
  assert.ok(target.z<cam.position.z);
 }
});
