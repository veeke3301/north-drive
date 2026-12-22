import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CABINS} from '../src/cabins.js';
import {windshieldAperture} from '../src/windshield-film.js';
import {MIRROR_FAR,MIRROR_HZ,makeRearViewMirror,mirrorMount,reflectionVolume} from '../src/rear-view-mirror.js';

test('glass alignment points backward along the car center with both driver seat orientations',()=>{
 for(const id of ['e34','jzx100']){
   const cfg=CABINS[id],mount=mirrorMount(id,cfg);
   const fromEye=mount.center.clone().sub(new T.Vector3(cfg.driverX,cfg.eyeY,cfg.eyeZ)).normalize();
   const n=new T.Vector3(0,0,1).applyQuaternion(mount.rotation);
   const backwards=fromEye.reflect(n);
   assert.ok(backwards.distanceTo(new T.Vector3(0,-.045,1).normalize())<1e-8);
   assert.ok(mount.center.y+mount.height/2<cfg.roofY);
   assert.ok(mount.width<.25&&mount.height<.075);
   const {lower,upper}=windshieldAperture(cfg);
   const at=y=>T.MathUtils.lerp(lower.z,upper.z,(y-lower.y)/(upper.y-lower.y));
   assert.ok(Math.abs(mount.anchor.z-at(mount.anchor.y)-.007)<1e-8);
   for(const side of [-1,1])for(const vert of [-1,1]){
     const p=new T.Vector3(side*(mount.width+.022)/2,vert*(mount.height+.014)/2,-.017)
       .applyQuaternion(mount.rotation).add(mount.center);
     assert.ok(p.z-at(p.y)>.010,'even the outer housing corners stay inside the wet windshield mesh');
   }
 }
 assert.equal(mirrorMount('w212',CABINS.w212),null);
 assert.equal(reflectionVolume(0,0,.01,.238,.068),null);
 assert.ok(MIRROR_FAR<80);
});

test('one bounded target and at most six passes per second, restoring state and refusing paused captures',()=>{
 const scene=new T.Scene(),cabin=new T.Group();scene.add(cabin);
 const eye=new T.PerspectiveCamera(63,1.8,.04,130);eye.position.set(CABINS.e34.driverX,CABINS.e34.eyeY,CABINS.e34.eyeZ);
 const sky=new T.Mesh(new T.SphereGeometry(195,8,6));sky.position.set(1,2,3);sky.scale.setScalar(1.02);scene.add(sky);
 const main={attachment:'keep'},disposed=[],poses=[];
 const gl={target:main,cube:2,mip:1,shadowMap:{autoUpdate:true,needsUpdate:true},info:{render:{calls:10,triangles:20}},
   getRenderTarget(){return this.target;},getActiveCubeFace(){return this.cube;},getActiveMipmapLevel(){return this.mip;},
   setRenderTarget(target,cube=0,mip=0){
     this.target=target;this.cube=cube;this.mip=mip;
     if(target?.isRenderTarget&&!target.qa){
       target.qa=true;target.addEventListener('dispose',()=>disposed.push(target));
       assert.deepEqual([target.width,target.height,target.samples,target.depthBuffer,target.stencilBuffer],[224,64,0,true,false]);
     }
   },
   render(s,c){
     assert.equal(s,scene);assert.equal(cabin.visible,false);assert.equal(this.shadowMap.autoUpdate,false);
     assert.equal(this.shadowMap.needsUpdate,false);assert.equal(c.far,65);
     assert.deepEqual(sky.position.toArray(),c.position.toArray());assert.ok(sky.scale.x*195<MIRROR_FAR);
     poses.push(c.position.clone());
   },
 };
 const mirror=makeRearViewMirror(gl,scene,false,sky);
 const frontPose=()=>[eye.position.toArray(),eye.quaternion.toArray(),eye.projectionMatrix.toArray()];
 const originalView=frontPose();
 const step=(elapsed,drive=true,enabled=true)=>mirror.update({enabled,drive,cabin,id:'e34',cfg:CABINS.e34,viewer:eye,elapsed});
 step(0,false);assert.equal(mirror.diagnostics().size,null);
 for(let i=0;i<120;i++)step(i/120);
 assert.deepEqual(frontPose(),originalView);
 assert.equal(poses.length,MIRROR_HZ);assert.equal(new Set(poses.map(v=>v.z)).size,1);assert.ok(poses[0].z<-.5);
 assert.equal(gl.target,main);assert.equal(gl.cube,2);assert.equal(gl.mip,1);
 assert.deepEqual(sky.position.toArray(),[1,2,3]);assert.equal(sky.scale.x,1.02);
 assert.equal(cabin.visible,true);assert.deepEqual(gl.shadowMap,{autoUpdate:true,needsUpdate:true});
 const group=cabin.getObjectByName('interior-central-rear-view');assert.ok(group.visible);
 assert.ok(mirror.diagnostics().ndc[0]>0);assert.ok(mirror.diagnostics().ndc[1]>.22);
 step(10,false);assert.equal(poses.length,MIRROR_HZ);assert.equal(disposed.length,0);
 step(11,true,false);assert.equal(disposed.length,1);assert.equal(cabin.children.length,0);
 step(12,true);assert.equal(poses.length,MIRROR_HZ+1);
 mirror.reset();assert.equal(disposed.length,2);
 step(13,false);assert.equal(mirror.diagnostics().size,null);
 step(14,true);assert.equal(poses.length,MIRROR_HZ+2);
 eye.aspect=.7;step(15);assert.equal(disposed.length,3);assert.equal(mirror.diagnostics().size,null);
});

test('a failed rear pass cannot break the visible renderer or retain a broken attachment',()=>{
 const scene=new T.Scene(),cabin=new T.Group();scene.add(cabin);
 const eye=new T.PerspectiveCamera(63,1.8);eye.position.set(CABINS.jzx100.driverX,CABINS.jzx100.eyeY,CABINS.jzx100.eyeZ);
 let calls=0;
 const gl={target:null,shadowMap:{autoUpdate:true,needsUpdate:false},
   getRenderTarget(){return this.target;},getActiveCubeFace(){return 0;},getActiveMipmapLevel(){return 0;},
   setRenderTarget(v){this.target=v;},render(){calls++;throw Error('GPU target failed');}};
 const mirror=makeRearViewMirror(gl,scene,true);
 const step=elapsed=>mirror.update({enabled:true,drive:true,cabin,id:'jzx100',cfg:CABINS.jzx100,viewer:eye,elapsed});
 assert.doesNotThrow(()=>step(0));assert.equal(calls,1);assert.equal(gl.target,null);
 assert.equal(cabin.visible,true);assert.equal(cabin.children.length,0);
 assert.equal(mirror.diagnostics().failed,true);assert.equal(mirror.diagnostics().size,null);
 step(1);assert.equal(calls,1);
 mirror.reset();step(2);assert.equal(calls,2);
});
