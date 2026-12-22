const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const baseDistance=6.85, shoulder=.39, yawLimit=Math.PI/12;

// The only persistent state is local camera rig orientation/height/lens.
// Never interpolate world-space positions: that adds v / damping metres to
// the following distance, even on a perfectly straight road.
export function makeChaseCamera(){
 let yaw=0,height=0,lookUp=0,zoom=0,distance=baseDistance,ready=false;
 return function follow(camera,target,rover,heading,grade,speed,dt,reduced,snap,distanceRatio=1){
   const wanted=Math.atan2(-heading.x,-heading.z);
   const v=Math.max(0,speed), step=clamp(Number.isFinite(dt)?dt:0,0,.15);
   const reset=snap||!ready||camera.position.distanceToSquared(rover)>36**2;
   const mix=reset?1:-Math.expm1(-step*8);
   const diff=wrap(yaw-wanted);
   yaw=wrap(wanted+(reset?0:clamp(diff*(1-mix),-yawLimit,yawLimit)));
   const h=2.9+(reduced?0:Math.min(v*.004,.42)),up=1.05+grade*7;
   const speedLens=reduced?0:Math.min(v*.018,2),wantedDistance=baseDistance*distanceRatio;
   if(reset||reduced||Math.abs(wantedDistance-distance)<.001)distance=wantedDistance;
   else distance+=(wantedDistance-distance)*mix;
   height+=(h-height)*mix;lookUp+=(up-lookUp)*mix;zoom=reduced?0:zoom+(speedLens-zoom)*mix;
   // With a shorter arm the stock height/pitch put the rear bumper below
   // the frame. Tuck close views down toward the car and aim slightly lower.
   // The default and all farther distances keep their previous framing.
   const close=Math.max(0,1-distance/baseDistance);
   const sx=Math.sin(yaw),cz=Math.cos(yaw);
   camera.position.set(rover.x+distance*sx+shoulder*cz,rover.y+height*(1-2*close),rover.z+distance*cz-shoulder*sx);
   target.set(rover.x-15.2*sx,rover.y+lookUp-11.5*close,rover.z-15.2*cz);
   ready=true;
   return 53+(camera.aspect<1?23:0)+zoom;
 };
}
