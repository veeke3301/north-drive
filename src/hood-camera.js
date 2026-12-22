const limit=(n,min,max)=>Math.max(min,Math.min(max,n));

// A closed list shared by the HUD, keyboard cycle and persisted selection.
// Keep the original default and original first step into the cockpit.
export const VIEW_LABELS=Object.freeze({chase:'СЗАДИ',cockpit:'САЛОН',hood:'КАПОТ'});
export const normalizeCameraView=value=>typeof value==='string'&&Object.hasOwn(VIEW_LABELS,value)?value:'chase';
export function nextCameraView(value){
 const view=normalizeCameraView(value);
 return view==='chase'?'cockpit':view==='cockpit'?'hood':'chase';
}

export function makeHoodCamera(){
 let pitch=0,zoom=0;
 return function follow(camera,target,mount,car,heading,grade,state,dt,reduced,snap){
   const speed=Math.max(0,state.speed);
   const bob=reduced?0:Math.sin(state.s*2.65)*Math.min(.010,speed*.00013);
   // Exact vehicle-local mounting: damping this in world space throws it
   // backward through the glass and bonnet when the car accelerates.
   camera.position.set(0,mount.y+bob,mount.z).applyQuaternion(car.quaternion).add(car.position);
   const nextPitch=limit(grade*.48-.063,-.13,.025);
   const mix=snap||reduced?1:-Math.expm1(-limit(Number.isFinite(dt)?dt:0,0,.10)*12);
   pitch+=(nextPitch-pitch)*mix;
   const wantedZoom=reduced?0:Math.min(2,speed*.018);
   zoom+=mix*(wantedZoom-zoom);
   target.copy(camera.position).addScaledVector(heading,24);target.y+=24*pitch;
   return (camera.aspect<1?75:62)+zoom;
 };
}
