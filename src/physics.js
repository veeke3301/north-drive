import {manualDriveLimit,manualGearTarget} from './manual-transmission.js';
import {sampleRoad} from './road.js';
import {DEFAULT_VEHICLE_ID,getVehicle} from './vehicles.js';
import {exteriorSpec} from './exterior-specs.js';
import {yawStabilityCorrection} from './stability-assist.js';
import {handlingProfile,poweredDriftEntry} from './handling-modes.js';
export const MASS=getVehicle(DEFAULT_VEHICLE_ID).mass;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const smooth=(a,b,k)=>a+(b-a)*k;
const TAU=Math.PI*2;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// A tire crosses the shoulder over its contact patch and the loose edge
// material. During that crossing each axle retains grip from its other tire.
const shoulderBlend=.22;
function outsideTire(offset,edge){
 const q=clamp((Math.abs(offset)-edge+shoulderBlend)/(2*shoulderBlend),0,1);
 return q*q*(3-2*q);
}
function outsideAxle(offset,span,edge){
 return (outsideTire(offset-span,edge)+outsideTire(offset+span,edge))*.5;
}
export function createCar(vehicleId=DEFAULT_VEHICLE_ID){
 const profile=getVehicle(vehicleId);
 return {vehicleId:profile.id,s:0,offset:1.55,yaw:0,v:0,vy:0,omega:0,steer:0,gear:1,rpm:profile.idleRpm,speed:0,
   distance:0,time:0,slip:0,spin:0,accel:0,roll:0,shiftTime:0,reverseHold:0,driftBlend:0,surface:'snow',shoulderLoad:0,snowLoad:0};
}
export function resetCar(c,road=sampleRoad(c.s)) {
 const {vehicleId,s,distance,time}=c;
 Object.assign(c,createCar(vehicleId),{s,distance,time,surface:road.surface??'asphalt'});
}
export function stepCar(c,input,dt,road=sampleRoad(c.s)){
 if (!(dt>0)) return c;
 const p=getVehicle(c.vehicleId);
 const mass=p.mass,LF=p.frontAxle,LR=p.rearAxle,WB=LF+LR;
 const h=Math.min(dt,0.05);
 const t=clamp(Number(input.throttle)||0,0,1), brake=clamp(Number(input.brake)||0,0,1);
 const hand=Boolean(input.handbrake), target=clamp(Number(input.steer)||0,-1,1);
 const edge=road.width/2;
 const roadGrip=road.grip??({asphalt:.79,snow:.43,ice:.28})[road.surface]??.55,offGrip=road.offGrip??.31;
 const {frontTrack,rearTrack}=exteriorSpec(c.vehicleId);
 const ax=Math.sin(c.yaw), tangent=Math.cos(c.yaw),span=Math.abs(tangent)*.5;
 const frontOff=outsideAxle(c.offset+LF*ax,frontTrack*span,edge);
 const rearOff=outsideAxle(c.offset-LR*ax,rearTrack*span,edge);
 const frontGrip=smooth(roadGrip,offGrip,frontOff),rearGrip=smooth(roadGrip,offGrip,rearOff);
 // Keep the single HUD label; individual tire contact stays continuous.
 c.surface=Math.abs(c.offset)>edge+.30?(road.offSurface??'snow'):road.surface??'asphalt';
 const handling=handlingProfile(input.handlingMode);
 c.steer=smooth(c.steer,target,1-Math.exp(-h*(target===0?handling.centre:handling.turn)));
 c.reverseHold=brake>0.7 && t<0.05 && Math.abs(c.v)<0.36 ? c.reverseHold+h : 0;
 if(c.gear!==-1 && c.reverseHold>0.4) c.gear=-1;
 if(c.gear===-1 && t>0 && c.v>-.4){c.gear=1;c.reverseHold=0;}
 const manual=input.transmission==='manual';
 const ratio=(c.gear<0?p.reverseRatio:p.gears[c.gear-1])*p.finalDrive;
 const wheelRPM=Math.abs(c.v)*60/(p.wheelRadius*TAU);
 c.rpm=smooth(c.rpm,clamp(Math.max(wheelRPM*ratio,p.idleRpm+t*440+(c.spin||0)*720),p.idleRpm-70,p.redline),1-Math.exp(-h*12));
 c.shiftTime=Math.max(0,c.shiftTime-h);
 if(c.gear>0 && c.shiftTime===0){
   if(manual){
     const gear=manualGearTarget(p,c.gear,input.shift,wheelRPM);
     if(gear!==c.gear){c.gear=gear;c.shiftTime=p.shiftDelay;}
   }
   else if(c.rpm>p.shiftUpRpm && c.gear<p.gears.length){c.gear++;c.shiftTime=p.shiftDelay;}
   else if(c.rpm<p.shiftDownRpm && c.gear>1){c.gear--;c.shiftTime=p.id==='e34'?0.14:p.shiftDelay*.75;}
 }
 const dir=c.gear<0?-1:1;
 const gas=dir<0?brake:t;
 const b=dir<0?t:brake;
 const pulse=Math.sin(clamp(c.rpm/8000,0,1)*Math.PI);
 const torqueCurve=p.engine==='v8-turbo'? .89+.11*pulse : p.engine==='i6-turbo'?
   .62+.38*clamp((c.rpm-900)/2900,0,1) : p.engine==='i4'? .64+.36*pulse : .72+.28*pulse;
 const revLimit=manual&&c.gear>0?manualDriveLimit(p.redline,wheelRPM*ratio):1;
 const drive=(c.shiftTime>0?0.14:1)*dir*gas*p.torqueNm*torqueCurve*ratio*p.efficiency/p.wheelRadius*revLimit;
 const drag=(c.v*p.aero*Math.abs(c.v))+Math.sign(c.v)*smooth(p.rollingResistance,260,(frontOff+rearOff)*.5)*Math.min(1,Math.abs(c.v)*5);
 const massScale=mass/MASS;
 const frontN=clamp(mass*9.81*LR/WB-mass*c.accel*p.cgHeight/WB,4400*massScale,12100*massScale);
 const rearN=mass*9.81-frontN;
 // Load-weighted audio signals never feed back into grip or drivetrain.
 c.shoulderLoad=(frontN*frontOff+rearN*rearOff)/(mass*9.81);
 const roadSnow=clamp(road.snow??Number(road.surface==='snow'),0,1);
 c.snowLoad=smooth(roadSnow,Number((road.offSurface??'snow')==='snow'),c.shoulderLoad);
 const maxF=frontN*frontGrip,maxR=rearN*rearGrip;
 const grip=frontGrip===rearGrip?frontGrip:(maxF+maxR)/(mass*9.81);
 const moving=Math.sign(c.v || dir);
 const frontDrive=drive*p.frontDrive,rearDrive=drive*(1-p.frontDrive);
 const sensitivity=Number.isFinite(input.steeringSensitivity)?clamp(input.steeringSensitivity,.55,1.35):1;
 const speed=Math.abs(c.v);
 c.driftBlend=smooth(c.driftBlend||0,hand?1:0,1-Math.exp(-h*(hand?14:9)));
 const steeringRange=.58*p.steerScale/(1+speed*.043);
 // At speed a keyboard's full input means the best achievable turn, not
 // forcing the full steering rack when the tires cannot follow it.
 const lateralLimit=Math.atan(WB*9.81*grip*1.30/Math.max(14,speed*speed));
 const countering=c.steer*c.omega<0?clamp((Math.abs(c.omega)-.14)/.23,0,1):0;
 const driftIntent=poweredDriftEntry(handling,c.v,t,c.steer,c.driftBlend);
 // On ice the added steering/rotation has less authority, rather than
 // asking the already-sliding tire for the same transient as dry asphalt.
 const driftEntry=driftIntent>0?driftIntent*(.60+.40*clamp((grip-.28)/.58,0,1)):0;
 let driftRange=(c.driftBlend*.091+.032*countering)/(1+speed*.018);
 if(driftEntry>0)driftRange+=.070*driftEntry/(1+speed*.018);
 const angle=c.steer*sensitivity*Math.min(steeringRange,lateralLimit+driftRange);
 const absV=Math.max(2,Math.abs(c.v));
 const slipF=angle*moving-Math.atan2(c.vy+LF*c.omega,absV);
 const slipR=-Math.atan2(c.vy-LR*c.omega,absV);
 const fRequest=maxF>0?clamp((frontDrive-moving*b*8500*massScale*Math.min(1,speed*6))/maxF,-1,1):0;
 const rRequest=maxR>0?clamp((rearDrive-moving*(b*3600+c.driftBlend*8000)*massScale*Math.min(1,speed*7))/maxR,-1,1):0;
 // Tire slip needs a rolling contact patch. Blend the dynamic lateral
 // model in after launch: at rest a turned wheel must not already exert
 // full sideways force (and its backward projection must not pin the car).
 const rolling=clamp(speed/4.5,0,1);
 const lateralContact=rolling*rolling*(3-2*rolling);
 const fTurn=lateralContact*Math.tanh(slipF*smooth(roadGrip<.48?9.8:12,offGrip<.48?9.8:12,frontOff));
 let rTurn=lateralContact*(1-.72*c.driftBlend)*Math.tanh(slipR*smooth(roadGrip<.48?8.2:11,offGrip<.48?8.2:11,rearOff));
 // Only the requested cornering effort changes while intentionally drifting.
 // The actual rear tire friction budget (maxR) and ellipse are unchanged.
 if(driftEntry>0)rTurn*=1-.20*driftEntry;
 // Share each tire's friction budget between longitudinal and lateral
 // effort. Saturated throttle no longer switches rear lateral grip to zero.
 const fScale=maxF/Math.max(1,Math.hypot(fRequest,fTurn));
 const rScale=maxR/Math.max(1,Math.hypot(rRequest,rTurn));
 const fLong=fRequest*fScale,rLong=rRequest*rScale;
 const fLat=fTurn*fScale,rLat=rTurn*rScale;
 const a=(fLong*Math.cos(angle)+rLong-fLat*Math.sin(angle)-drag-mass*9.81*(road.grade??0))/mass;
 const yawCoupling=c.omega*c.vy;
 let parked=false,acceleration=a;
 // The parking brake can apply static force at zero wheel speed. The rear
 // tyres must be able to supply the required impulse; propulsion bypasses it.
 const sideways=Math.abs(c.vy);
 if(hand&&gas===0&&speed<.25&&sideways<.12){
   const desiredRear=rLong-mass*(c.v/h+a+yawCoupling);
   const rearReserve=Math.sqrt(Math.max(0,maxR*maxR-rLat*rLat));
   const hold=Math.min(rearReserve,(8000+b*3600)*massScale);
   if(hold>0){
     const appliedRear=clamp(desiredRear,-hold,hold);
     const nearStop=clamp((.25-speed)/.19,0,1)*clamp((.12-sideways)/.08,0,1);
     const blend=nearStop*nearStop*(3-2*nearStop);
     parked=blend===1&&appliedRear===desiredRear;
     acceleration=parked?-c.v/h-yawCoupling:a+blend*(appliedRear-rLong)/mass;
   }
 }
 c.accel=smooth(c.accel,acceleration,0.15);
 const cross=(fLat*Math.cos(angle)+rLat+fLong*Math.sin(angle))/mass;
 const torque=LF*(fLat*Math.cos(angle)+fLong*Math.sin(angle))-LR*rLat;
 const newV=parked?0:clamp(c.v+h*(acceleration+yawCoupling),-p.reverseLimit,p.forwardLimit);
 c.v=(Math.sign(newV)!==Math.sign(c.v) && c.v!==0 && (b>0||hand) && gas===0)?0:newV;
 if (Math.abs(c.v)<3) {
   c.vy *= Math.exp(-h*6);
   c.omega=smooth(c.omega,c.v*Math.tan(angle)/WB,1-Math.exp(-h*12));
 } else {
   c.vy=clamp(c.vy+h*(cross-c.omega*c.v),-23,23);
   // The optional yaw correction returns progressively when the handbrake
   // is released. Opting out does not alter any tire contact or grip limit.
   let correction=input.stabilityAssist===false?0:
     yawStabilityCorrection(c,angle,grip,absV,moving,WB,LF*maxF,LR*maxR,p.yawInertia);
   if(handling.yaw!==1)correction*=handling.yaw;
   c.omega=clamp(c.omega+h*(torque+correction)/p.yawInertia,-2.5,2.5);
 }
 const fwd=c.v*tangent-c.vy*ax;
 const lateral=c.v*ax+c.vy*tangent;
 const ds=h*fwd/Math.hypot(1,road.slope??0);
 c.yaw=wrap(c.yaw+h*c.omega-(road.curve??0)*ds*Math.hypot(1,road.slope??0));
 c.s+=ds;c.offset+=h*lateral;
 if (Math.abs(c.offset)>34){
   c.offset=Math.sign(c.offset)*34; c.v*=0.71; c.vy*=0.44;
 }
 c.speed=Math.hypot(c.v,c.vy)*3.6;
 c.distance+=Math.hypot(c.v,c.vy)*h;
 c.time+=h;c.slip=smooth(c.slip,Math.max(Math.abs(slipR)*0.8,Math.abs(slipF)*0.42),1-Math.exp(-h*10));
 const surplus=Math.max(0,Math.abs(frontDrive)-maxF)+Math.max(0,Math.abs(rearDrive)-maxR);
 c.spin=smooth(c.spin,clamp(surplus/(6400*massScale),0,1),0.14);
 c.roll=smooth(c.roll,clamp(-cross*0.017,-0.13,0.13),1-Math.exp(-h*6));
 return c;
}
