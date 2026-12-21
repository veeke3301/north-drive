import {sampleRoad} from './road.js';
import {DEFAULT_VEHICLE_ID,getVehicle} from './vehicles.js';
export const MASS=getVehicle(DEFAULT_VEHICLE_ID).mass;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const smooth=(a,b,k)=>a+(b-a)*k;
const TAU=Math.PI*2;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function createCar(vehicleId=DEFAULT_VEHICLE_ID){
 const profile=getVehicle(vehicleId);
 return {vehicleId:profile.id,s:0,offset:1.55,yaw:0,v:0,vy:0,omega:0,steer:0,gear:1,rpm:profile.idleRpm,speed:0,
   distance:0,time:0,slip:0,spin:0,accel:0,roll:0,shiftTime:0,reverseHold:0,surface:'snow'};
}
export function resetCar(c) {
 const {vehicleId,s,distance,time}=c;
 Object.assign(c,createCar(vehicleId),{s,distance,time});
}
export function stepCar(c,input,dt,road=sampleRoad(c.s)){
 if (!(dt>0)) return c;
 const p=getVehicle(c.vehicleId);
 const mass=p.mass,LF=p.frontAxle,LR=p.rearAxle,WB=LF+LR;
 const h=Math.min(dt,0.05);
 const t=clamp(Number(input.throttle)||0,0,1), brake=clamp(Number(input.brake)||0,0,1);
 const hand=Boolean(input.handbrake), target=clamp(Number(input.steer)||0,-1,1);
 const off=Math.abs(c.offset)>road.width/2+0.30;
 const grip=off?0.31:(road.grip ?? ({asphalt:0.79,snow:0.43,ice:0.28})[road.surface] ?? 0.55);
 c.surface=off?'snow':road.surface??'asphalt';
 c.steer=smooth(c.steer,target,1-Math.exp(-h*(target===0?10:7)));
 c.reverseHold=brake>0.7 && t<0.05 && Math.abs(c.v)<0.36 ? c.reverseHold+h : 0;
 if(c.gear!==-1 && c.reverseHold>0.4) c.gear=-1;
 if(c.gear===-1 && t>0 && c.v>-.4){c.gear=1;c.reverseHold=0;}
 const ratio=(c.gear<0?p.reverseRatio:p.gears[c.gear-1])*p.finalDrive;
 const wheelRPM=Math.abs(c.v)*60/(p.wheelRadius*TAU);
 c.rpm=smooth(c.rpm,clamp(Math.max(wheelRPM*ratio,p.idleRpm+t*440+(c.spin||0)*720),p.idleRpm-70,p.redline),1-Math.exp(-h*12));
 c.shiftTime=Math.max(0,c.shiftTime-h);
 if(c.gear>0 && c.shiftTime===0){
   if(c.rpm>p.shiftUpRpm && c.gear<p.gears.length){c.gear++;c.shiftTime=p.shiftDelay;}
   else if(c.rpm<p.shiftDownRpm && c.gear>1){c.gear--;c.shiftTime=p.id==='e34'?0.14:p.shiftDelay*.75;}
 }
 const dir=c.gear<0?-1:1;
 const gas=dir<0?brake:t;
 const b=dir<0?t:brake;
 const pulse=Math.sin(clamp(c.rpm/8000,0,1)*Math.PI);
 const torqueCurve=p.engine==='v8-turbo'? .89+.11*pulse : p.engine==='i6-turbo'?
   .62+.38*clamp((c.rpm-900)/2900,0,1) : p.engine==='i4'? .64+.36*pulse : .72+.28*pulse;
 const drive=(c.shiftTime>0?0.14:1)*dir*gas*p.torqueNm*torqueCurve*ratio*p.efficiency/p.wheelRadius;
 const drag=(c.v*p.aero*Math.abs(c.v))+Math.sign(c.v)*(off?260:p.rollingResistance)*Math.min(1,Math.abs(c.v)*5);
 const massScale=mass/MASS;
 const frontN=clamp(mass*9.81*LR/WB-mass*c.accel*p.cgHeight/WB,4400*massScale,12100*massScale);
 const rearN=mass*9.81-frontN;
 const maxF=frontN*grip,maxR=rearN*grip;
 const moving=Math.sign(c.v || dir);
 const frontDrive=drive*p.frontDrive,rearDrive=drive*(1-p.frontDrive);
 const fLong=clamp(frontDrive-moving*b*8500*massScale*Math.min(1,Math.abs(c.v)*6),-maxF,maxF);
 const rLong=clamp(rearDrive-moving*(b*3600+(hand?8000:0))*massScale*Math.min(1,Math.abs(c.v)*7),-maxR,maxR);
 const sensitivity=Number.isFinite(input.steeringSensitivity)?clamp(input.steeringSensitivity,.55,1.35):1;
 const angle=c.steer*(0.58*sensitivity*p.steerScale/(1+Math.abs(c.v)*0.043));
 const absV=Math.max(2,Math.abs(c.v));
 const slipF=angle*moving-Math.atan2(c.vy+LF*c.omega,absV);
 const slipR=-Math.atan2(c.vy-LR*c.omega,absV);
 const fLat=Math.tanh(slipF*(grip<.48?9.8:12.0))*Math.sqrt(Math.max(0,maxF**2-fLong**2));
 const rLat=(hand?0.35:1)*Math.tanh(slipR*(grip<.48?8.2:11.0))*Math.sqrt(Math.max(0,maxR**2-rLong**2));
 const a=(fLong*Math.cos(angle)+rLong-fLat*Math.sin(angle)-drag-mass*9.81*(road.grade??0))/mass;
 c.accel=smooth(c.accel,a,0.15);
 const cross=(fLat*Math.cos(angle)+rLat+fLong*Math.sin(angle))/mass;
 const torque=LF*(fLat*Math.cos(angle)+fLong*Math.sin(angle))-LR*rLat;
 const newV=clamp(c.v+h*(a+c.omega*c.vy),-p.reverseLimit,p.forwardLimit);
 c.v=(Math.sign(newV)!==Math.sign(c.v) && c.v!==0 && (b>0||hand) && gas===0)?0:newV;
 if (Math.abs(c.v)<3) {
   c.vy *= Math.exp(-h*6);
   c.omega=smooth(c.omega,c.v*Math.tan(angle)/WB,1-Math.exp(-h*12));
 } else {
   c.vy=clamp(c.vy+h*(cross-c.omega*c.v),-23,23);
   c.omega=clamp(c.omega+h*torque/p.yawInertia,-2.5,2.5);
 }
 const fwd=c.v*Math.cos(c.yaw)-c.vy*Math.sin(c.yaw);
 const lateral=c.v*Math.sin(c.yaw)+c.vy*Math.cos(c.yaw);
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
