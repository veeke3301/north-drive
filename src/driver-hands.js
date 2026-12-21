import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=t=>t*t*(3-2*t);
const finite=v=>Number.isFinite(v)?v:0;
const clamp01=v=>clamp(finite(v),0,1);
const reachRates={gear:[.16,.11,.24],brake:[.18,.00,.25]};

// The gearbox is automatic in the simulator. The animation consumes actual
// gear transitions / parking brake application; it does not change control.
export function makeDriverAction(){
 let lastGear=null,timer=Infinity,gap=Infinity,carTime=null,brakeMix=0,braking=false;
 return function update(state={},dt=0,active=true){
   dt=clamp(finite(dt),0,.10);
   const elapsed=Number.isFinite(state.time)?state.time:null;
   const newSession=elapsed!==null&&carTime!==null&&elapsed<carTime;
   if(!active||gap>.18||newSession){
     lastGear=null;timer=Infinity;brakeMix=0;braking=false;
   }
   gap=active?0:gap+dt;carTime=elapsed;
   if(!active)return {mode:'wheel',gear:0,brake:0};
   const gear=Number.isInteger(state.gear)?state.gear:null, brakingNow=clamp01(state.driftBlend)>.17;
   if(brakingNow!==braking){braking=brakingNow;timer=Infinity;}
   if(lastGear!==null&&gear!==null&&gear!==lastGear&&!braking)timer=0;
   lastGear=gear;
   brakeMix=clamp01(brakeMix+(braking?dt/reachRates.brake[0]:-dt/reachRates.brake[2]));
   const [reach,hold,back]=reachRates.gear;
   let shift=0;
   if(timer<reach)shift=ease(timer/reach);
   else if(timer<reach+hold)shift=1;
   else if(timer<reach+hold+back)shift=ease(1-(timer-reach-hold)/back);
   timer+=dt;
   return brakeMix>0?{mode:'brake',gear:0,brake:ease(brakeMix)}:
      {mode:shift>0?'gear':'wheel',gear:shift,brake:0};
 };
}

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const UP=vec(0,1,0),Z=vec(0,0,1);
const sleeveMat=new T.MeshStandardMaterial({color:0x30363c,roughness:.93});
const cuffMat=new T.MeshStandardMaterial({color:0x20272c,roughness:1});
const leather=new T.MeshStandardMaterial({color:0x212327,roughness:.82,emissive:0x18161a,emissiveIntensity:.13});
const panels=new T.MeshStandardMaterial({color:0x3c393b,roughness:.86});
const stalkMat=new T.MeshStandardMaterial({color:0x28272a,roughness:.82});
const detailMat=new T.MeshStandardMaterial({color:0x71777a,roughness:.43,metalness:.64});
const sleeveGeo=new T.CylinderGeometry(.76,1,1,10,1);
const cuffGeo=new T.CylinderGeometry(.925,1,1,10,1);
const unit=vec(),mid=vec();
let gloveShape;
function part(a,b,r,tip=r){
 const p=vec(...a),d=vec(...b).sub(p);
 const geo=new T.CylinderGeometry(tip,r,d.length(),8,1);
 geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP,d.clone().normalize()));
 return geo.translate(...p.addScaledVector(d,.5).toArray());
}
function ell(x,y,z,w,h,d){
 return new T.SphereGeometry(1,10,7).scale(w,h,d).translate(x,y,z);
}
function gloveGeometries(){
 if(gloveShape)return gloveShape;
 const core=[ell(0,.007,.002,.034,.052,.025),ell(0,-.027,.001,.028,.027,.025)];
 const seam=[ell(0,.010,.018,.028,.034,.010)];
 for(let i=0;i<4;i++){
   const x=(i-1.5)*.016, ln=[.038,.047,.044,.032][i];
   const p=[x,.044,.002],q=[x,.045+ln*.47,-.011],r=[x*.96,.047+ln*.54,-.027],s=[x*.9,.048+ln*.35,-.037];
   core.push(part(p,q,.009,.009),ell(...q,.009,.010,.009),part(q,r,.009,.008),ell(...r,.008,.009,.008),part(r,s,.008,.007),ell(...s,.007,.008,.007));
   seam.push(ell(x,.040,.014,.006,.010,.005));
 }
 const thumb1=[.039,.019,-.008],thumb2=[.042,.037,-.020];
 core.push(part([.022,-.007,.003],thumb1,.013,.011),ell(...thumb1,.012,.014,.011),part(thumb1,thumb2,.011,.009),ell(...thumb2,.010,.011,.010));
 gloveShape=[core,seam].map(items=>{
   const geo=mergeGeometries(items);
   for(const g of items)g.dispose();
   return geo;
 });
 return gloveShape;
}
function makeArm(left){
 const root=new T.Group(),hand=new T.Group(),[body,detail]=gloveGeometries();
 hand.add(new T.Mesh(body,leather),new T.Mesh(detail,panels));hand.scale.x=left?1:-1;
 const upper=new T.Mesh(sleeveGeo,sleeveMat),lower=new T.Mesh(sleeveGeo,sleeveMat),cuff=new T.Mesh(cuffGeo,cuffMat);
 root.add(upper,lower,cuff,hand);
 return {root,hand,upper,lower,cuff,wrist:vec(),elbow:vec(),shoulder:vec(),cuffBack:vec(),
   grip:vec(),target:vec(),radial:vec(),y:vec(),x:vec(),z:vec(),rotation:new T.Quaternion(),reach:new T.Quaternion(),basis:new T.Matrix4()};
}
function segment(mesh,a,b,rx,rz){
 unit.subVectors(b,a);const len=unit.length();
 mesh.position.copy(mid.copy(a).addScaledVector(unit,.5));
 mesh.quaternion.setFromUnitVectors(UP,unit.multiplyScalar(1/Math.max(len,.00001)));
 mesh.scale.set(rx,len,rz);
}
function knob(w,h,d,x,y,z,mat){
 const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
 mesh.position.set(x,y,z);
 return mesh;
}
function brakeControl(cfg){
 const {dashY:y,dashZ:z,driverX:d,console:k}=cfg;
 const root=new T.Group(),pivot=new T.Group(),target=vec(),start=vec();
 const rightHandDrive=d>0,side=rightHandDrive?-1:1;
 if(k==='screen'||k==='inset'){
   // Compact controls rather than a traditional center-console lever.
   const x=k==='screen'?-.032:d-.195;
   root.position.set(x,y-.245,z+(k==='screen'?.587:.326));
   root.add(knob(.074,.022,.065,0,0,0,stalkMat));
   if(k==='inset')root.add(knob(.092,.067,.135,0,-.013,-.059,stalkMat));
   pivot.add(knob(.041,.016,.027,0,.020,-.006,detailMat));
   start.set(.001,.036,-.006);
 }else{
   const x=(k==='classic'?d*.085:0)-side*.077;
   root.position.set(x,y-.284,z+.847);
   root.add(knob(.078,.030,.201,0,0,-.065,stalkMat),
     knob(.224,.086,.370,side*.074,-.056,-.120,stalkMat));
   pivot.add(knob(.039,.042,.183,0,.056,-.069,stalkMat),
     knob(.041,.043,.082,0,.058,-.134,leather),
     knob(.023,.026,.014,0,.059,-.181,detailMat));
   start.set(0,.083,-.132);
 }
 root.add(pivot);
 return {root,pivot,target,start,switch:k==='screen'||k==='inset',left:k==='inset'||rightHandDrive};
}

function selectorControl(cfg){
 const {dashY:y,dashZ:z,driverX:d,console:k}=cfg;
 const root=new T.Group(),pivot=new T.Group(),start=vec(0,.122,.009);
 root.position.set(k==='classic'?d*.085:0,y-.268,z+.510);
 root.add(knob(.074,.023,.077,0,0,0,stalkMat));
 const short=k==='screen'?-.021:0;
 const shaft=knob(k==='screen'?.037:.026,.094+short,.026,0,.048+short/2,.006,detailMat);
 shaft.rotation.x=.18;
 pivot.add(shaft,knob(k==='screen'?.057:.046,.032,.049,0,.100+short,.013,leather),
   knob(.019,.004,.018,0,.118+short,.011,detailMat));
 start.y+=short;
 root.add(pivot);
 return {root,pivot,start};
}

export function makeDriverHands(cfg,wheel,radius){
 const root=new T.Group(),brake=brakeControl(cfg),selector=selectorControl(cfg),left=makeArm(true),right=makeArm(false),action=makeDriverAction();
 root.add(left.root,right.root);
 const sign=Math.sign(cfg.driverX),centerHand=sign<0?right:left;
 const wheelPlane=new T.Quaternion(),rotationZ=new T.Quaternion();
 const wheelNormal=vec(),steerUp=vec(),gearTarget=vec(),brakeTarget=vec();
 const read={mode:'wheel',steering:0,grip:[[],[]],selectorReach:0,brakeReach:0,control:0,selector:0};

 function update(state,angle,dt,active=true){
   root.visible=active;
   const pose=action(state,dt,active);
   if(!active)return;
   angle=finite(angle);
   wheelPlane.copy(wheel.quaternion);
   rotationZ.setFromAxisAngle(Z,angle);
   wheelNormal.copy(Z).applyQuaternion(wheelPlane);
   steerUp.copy(UP).applyQuaternion(wheelPlane);
   brake.pivot.rotation.x=brake.switch?-.20*pose.brake:.29*clamp01(state.driftBlend);
   brakeTarget.copy(brake.start).applyQuaternion(brake.pivot.quaternion).add(brake.root.position);
   selector.pivot.rotation.x=-.14*Math.max(0,pose.gear-.56)/.44;
   gearTarget.copy(selector.start).applyQuaternion(selector.pivot.quaternion).add(selector.root.position);
   const leverHand=brake.left?left:right;
   for(const [arm,isLeft] of [[left,true],[right,false]]){
     const xdir=isLeft?-1:1,base=isLeft?Math.PI*.83:Math.PI*.17;
     arm.radial.set(Math.cos(base),Math.sin(base),0).applyQuaternion(rotationZ).applyQuaternion(wheelPlane);
     arm.grip.copy(wheel.position).addScaledVector(arm.radial,radius+.016).addScaledVector(wheelNormal,.032);
     arm.y.copy(arm.radial).negate();arm.z.copy(wheelNormal);
     arm.x.crossVectors(arm.y,arm.z).normalize();
     arm.rotation.setFromRotationMatrix(arm.basis.makeBasis(arm.x,arm.y,arm.z));
     const n=arm===leverHand&&pose.brake>0?pose.brake:arm===centerHand?pose.gear:0;
     const dest=pose.brake>0?brakeTarget:gearTarget;
     arm.target.copy(arm.grip).lerp(dest,n);
     arm.target.y+=Math.sin(Math.PI*n)*.068;
     if(n>0){
       arm.y.set(-xdir*.26,-.32,-1).normalize();
       arm.x.crossVectors(arm.y,steerUp).normalize();
       arm.z.crossVectors(arm.x,arm.y).normalize();
       arm.reach.setFromRotationMatrix(arm.basis.makeBasis(arm.x,arm.y,arm.z));
       arm.rotation.slerp(arm.reach,n);
     }
     arm.hand.position.copy(arm.target);arm.hand.quaternion.copy(arm.rotation);
     arm.wrist.set(0,-.046,.003).applyQuaternion(arm.rotation).add(arm.target);
     arm.shoulder.set(cfg.driverX+xdir*.144,cfg.eyeY-.47,cfg.eyeZ+.258);
     arm.elbow.copy(arm.shoulder).lerp(arm.wrist,.52);
     arm.elbow.x+=xdir*.059*(1-n*.68);arm.elbow.y-=.088;arm.elbow.z+=.053;
     arm.cuffBack.copy(arm.wrist).lerp(arm.elbow,.15);
     segment(arm.upper,arm.shoulder,arm.elbow,.050,.044);
     segment(arm.lower,arm.elbow,arm.wrist,.044,.039);
     segment(arm.cuff,arm.cuffBack,arm.wrist,.036,.031);
   }
   read.mode=pose.mode;read.steering=angle;read.grip=[left.hand.position.toArray(),right.hand.position.toArray()];
   read.selectorReach=pose.gear;read.brakeReach=pose.brake;read.control=brake.pivot.rotation.x;read.selector=selector.pivot.rotation.x;
 }
 return {root,brake:brake.root,selector:selector.root,update,read};
}
