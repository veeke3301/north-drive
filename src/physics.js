import {sampleRoad} from './road.js';
export const MASS=1730;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const smooth=(a,b,k)=>a+(b-a)*k;
const LF=1.35, LR=1.41, WB=LF+LR;
const gears=[3.51,2.08,1.35,1,0.81];
const TAU=Math.PI*2;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function createCar(){
 return {s:0,offset:1.55,yaw:0,v:0,vy:0,omega:0,steer:0,gear:1,rpm:850,speed:0,
   distance:0,time:0,slip:0,spin:0,accel:0,roll:0,shiftTime:0,reverseHold:0,surface:'snow'};
}
export function resetCar(c) {
 const {s,distance,time}=c;
 Object.assign(c,createCar(),{s,distance,time});
}
export function stepCar(c,input,dt,road=sampleRoad(c.s)){
 if (!(dt>0)) return c;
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
 const ratio=(c.gear<0?3.23:gears[c.gear-1])*3.62;
 const wheelRPM=Math.abs(c.v)*60/(0.322*TAU);
 c.rpm=smooth(c.rpm,clamp(Math.max(wheelRPM*ratio,850+t*440+(c.spin||0)*720),780,7400),1-Math.exp(-h*12));
 c.shiftTime=Math.max(0,c.shiftTime-h);
 if(c.gear>0 && c.shiftTime===0){
   if(c.rpm>6550 && c.gear<5){c.gear++;c.shiftTime=0.19;}
   else if(c.rpm<1980 && c.gear>1){c.gear--;c.shiftTime=0.14;}
 }
 const dir=c.gear<0?-1:1;
 const gas=dir<0?brake:t;
 const b=dir<0?t:brake;
 const drive=(c.shiftTime>0?0.14:1)*dir*gas*340*(0.72+0.28*Math.sin(clamp(c.rpm/8000,0,1)*Math.PI))*ratio*0.87/0.322;
 const drag=(c.v*0.8*Math.abs(c.v))+Math.sign(c.v)*(off?260:125)*Math.min(1,Math.abs(c.v)*5);
 const frontN=clamp(MASS*9.81*LR/WB-MASS*c.accel*0.53/WB,4400,12100);
 const rearN=MASS*9.81-frontN;
 const maxF=frontN*grip,maxR=rearN*grip;
 const moving=Math.sign(c.v || dir);
 const fLong=clamp(-moving*b*8500*Math.min(1,Math.abs(c.v)*6),-maxF,maxF);
 const rLong=clamp(drive-moving*(b*3600+(hand?8000:0))*Math.min(1,Math.abs(c.v)*7),-maxR,maxR);
 const sensitivity=Number.isFinite(input.steeringSensitivity)?clamp(input.steeringSensitivity,.55,1.35):1;
 const angle=c.steer*(0.58*sensitivity/(1+Math.abs(c.v)*0.043));
 const absV=Math.max(2,Math.abs(c.v));
 const slipF=angle*moving-Math.atan2(c.vy+LF*c.omega,absV);
 const slipR=-Math.atan2(c.vy-LR*c.omega,absV);
 const fLat=Math.tanh(slipF*(grip<.48?9.8:12.0))*Math.sqrt(Math.max(0,maxF**2-fLong**2));
 const rLat=(hand?0.35:1)*Math.tanh(slipR*(grip<.48?8.2:11.0))*Math.sqrt(Math.max(0,maxR**2-rLong**2));
 const a=(fLong*Math.cos(angle)+rLong-fLat*Math.sin(angle)-drag-MASS*9.81*(road.grade??0))/MASS;
 c.accel=smooth(c.accel,a,0.15);
 const cross=(fLat*Math.cos(angle)+rLat+fLong*Math.sin(angle))/MASS;
 const torque=LF*(fLat*Math.cos(angle)+fLong*Math.sin(angle))-LR*rLat;
 const newV=clamp(c.v+h*(a+c.omega*c.vy),-14,70);
 c.v=(Math.sign(newV)!==Math.sign(c.v) && c.v!==0 && (b>0||hand) && gas===0)?0:newV;
 if (Math.abs(c.v)<3) {
   c.vy *= Math.exp(-h*6);
   c.omega=smooth(c.omega,c.v*Math.tan(angle)/WB,1-Math.exp(-h*12));
 } else {
   c.vy=clamp(c.vy+h*(cross-c.omega*c.v),-23,23);
   c.omega=clamp(c.omega+h*torque/2610,-2.5,2.5);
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
 c.spin=smooth(c.spin,clamp((Math.abs(drive)-maxR)/6400,0,1),0.14);
 c.roll=smooth(c.roll,clamp(-cross*0.017,-0.13,0.13),1-Math.exp(-h*6));
 return c;
}
