import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DoubleSide,MeshBasicMaterial,Group,PerspectiveCamera,Raycaster,Vector2,Vector3} from 'three';
import {makeGarageModel} from '../src/garage-models.js';
import {decodeJzxBody} from '../src/licensed-jzx-decode.js';
import {VIEW_LABELS,makeHoodCamera,nextCameraView,normalizeCameraView} from '../src/hood-camera.js';

const ids=['e34','priora','f90','jzx100','w212'];
test('camera sequence keeps chase default and cockpit first, then adds a saved hood view',()=>{
 assert.equal(normalizeCameraView(undefined),'chase');
 assert.equal(normalizeCameraView('__proto__'),'chase');
 assert.equal(normalizeCameraView('hood'),'hood');
 assert.equal(normalizeCameraView('cockpit'),'cockpit');
 assert.deepEqual(['chase','cockpit','hood'].map(nextCameraView),['cockpit','hood','chase']);
 assert.equal(VIEW_LABELS.hood,'КАПОТ');
});
test('hood mount stays in body coordinates while speeding, rebasing or stopping',()=>{
 const camera=new PerspectiveCamera(55,1.8),target=new Vector3(),car=new Group(),heading=new Vector3();
 const follow=makeHoodCamera(),mount={y:1.28,z:-1.22};
 for(let i=0;i<130;i++){
   car.position.set(i<40?54+i*2:1500-i*5,.2,i<90?-i*3:300);
   const yaw=.7*Math.sin(i/50);car.rotation.set(.03,yaw,.02);
   heading.set(-Math.sin(yaw),0,-Math.cos(yaw));
   const reduced=i>=80,c=follow(camera,target,mount,car,heading,.05,{s:i*4,speed:i*4},1/60,reduced,i===0);
   const local=car.worldToLocal(camera.position.clone());
   assert.ok(Math.abs(local.x)<1e-8&&Math.abs(local.z-mount.z)<1e-8);
   assert.ok(Math.abs(local.y-mount.y)<(reduced?1e-8:.01001));
   assert.ok(c>=62&&c<=64);
   if(reduced)assert.equal(c,62);
   assert.ok(heading.dot(target.clone().sub(camera.position))>23.9999);
 }
 camera.aspect=.50;
 assert.equal(follow(camera,target,mount,car,heading,.05,{s:0,speed:122},.016,true,true),75);
});
test('each real bonnet is visible along the bottom without blocking the road, including alternate JZX',()=>{
 const models=ids.map(id=>[id,makeGarageModel(id)]);
 const jzx=makeGarageModel('jzx100'),binary=readFileSync(new URL('../src/assets/jzx100-own-guest.glb',import.meta.url));
 const bytes=binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength);
 const view=new DataView(bytes);
 const materials=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,view.getUint32(12,true)))).materials;
 const shared=new MeshBasicMaterial({side:DoubleSide});
 const alt=decodeJzxBody(bytes,Object.fromEntries(materials.map(({name})=>[name,shared])));
 jzx.car.getObjectByName('dimensioned-shell').removeFromParent();
 jzx.car.getObjectByName('trim-details').removeFromParent();
 jzx.car.add(alt);models.push(['jzx100-alt',jzx]);
 const ray=new Raycaster(),heading=new Vector3(0,0,-1),target=new Vector3();
 for(const [id,{car,hoodMount}] of models)for(const aspect of [1.73,.5])for(const [grade,roll] of [[-.08,-.13],[0,0],[.08,.13]]){
   const camera=new PerspectiveCamera(62,aspect,.045,220),follow=makeHoodCamera();
   car.rotation.set(grade*.48,0,roll);car.updateMatrixWorld(true);
   camera.fov=follow(camera,target,hoodMount,car,heading,grade,{s:242,speed:122},.016,false,true);
   camera.updateProjectionMatrix();camera.lookAt(target);camera.updateMatrixWorld(true);
   const hit=(x,y)=>{ray.setFromCamera(new Vector2(x,y),camera);return ray.intersectObject(car,true)[0];};
   for(const x of [-.50,0,.50]){
     assert.equal(hit(x,.05),undefined,id+': visible road centre');
     assert.equal(hit(x,-.34),undefined,id+': unblocked mid-road');
   }
   const edge=hit(0,-.93);
   assert.ok(edge&&edge.distance>.32,id+': actual bonnet in frame without near clipping');
   assert.ok(car.worldToLocal(edge.point.clone()).y>.70,id+': upper body rather than grille');
 }
});
