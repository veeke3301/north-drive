import {Vector3} from 'three';

const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));

export function makeCockpitCamera(){
 const filteredDirection=new Vector3(),nextDirection=new Vector3();
 return function follow(camera,target,seat,car,heading,grade,state,dt,reduced,snap,fovRatio=1){
   // Anchor the view to the cabin, not the previous world position. Blending
   // world position moves the driver's eye backward by speed × time constant.
   const bob=reduced?0:Math.sin(state.s*2.7)*clamp(state.speed/1900,0,.021);
   camera.position.set(seat.driverX,seat.eyeY+bob,seat.eyeZ)
     .applyQuaternion(car.quaternion).add(car.position);

   // Smooth a direction, not a world-space look-at point; moving the car or
   // rebasing the road origin must not change the angle of the driver's gaze.
   const step=clamp(Number.isFinite(dt)?dt:0,0,.12);
   nextDirection.copy(heading).multiplyScalar(23);
   nextDirection.y=-1.65+grade*11;
   nextDirection.normalize();
   if(snap||!filteredDirection.lengthSq())filteredDirection.copy(nextDirection);
   else filteredDirection.lerp(nextDirection,1-Math.exp(-step*17)).normalize();
   target.copy(camera.position).addScaledVector(filteredDirection,23);

   // Only narrow the stock projection. The eye and direction are unchanged,
   // so this cannot reveal geometry outside any cabin’s original view.
   const stockFov=clamp(seat.view+(camera.aspect<1?14:0)+(reduced?0:state.speed*.042),62,84);
   const wantedFov=stockFov*fovRatio;
   if(snap||reduced||Math.abs(camera.fov-wantedFov)<.025)return wantedFov;
   return camera.fov+(wantedFov-camera.fov)*(1-Math.exp(-step*9));
 };
}
