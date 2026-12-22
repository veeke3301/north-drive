import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=t=>t*t*(3-2*t);
const finite=v=>Number.isFinite(v)?v:0;
const clamp01=v=>clamp(finite(v),0,1);
const reachRates={gear:[.16,.11,.24],brake:[.18,.00,.25]};

// Animation follows actual gear transitions (automatic or manual) and
// parking brake application; it does not change control.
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
const sleeveMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.92});
const cloth=new T.Color(0x424a53), ribbing=new T.Color(0x2a3036);
const leather=new T.MeshStandardMaterial({color:0x343238,roughness:.74,emissive:0x211c20,emissiveIntensity:.09});
const panels=new T.MeshStandardMaterial({color:0x454047,roughness:.86});
const stalkMat=new T.MeshStandardMaterial({color:0x28272a,roughness:.82});
const detailMat=new T.MeshStandardMaterial({color:0x71777a,roughness:.43,metalness:.64});
const handWrist=[0,-.042,0];
const RIGHT=vec(1,0,0),TAU=Math.PI*2;
let gloveShape;

function ringsIndex(rows,sides,cap){
 const ix=[];
 for(let i=1;i<rows;i++)for(let j=0;j<sides;j++){
   const k=(j+1)%sides,a=(i-1)*sides+j,b=i*sides+j,c=i*sides+k,d=(i-1)*sides+k;
   ix.push(a,b,c,a,c,d);
 }
 if(cap)for(let j=0;j<sides;j++){
   const k=(j+1)%sides;
   ix.push(rows*sides,j,k,rows*sides+1,(rows-1)*sides+k,(rows-1)*sides+j);
 }
 return ix;
}
// Elliptical sections normal to a curved centreline, analytic normals and
// no separate geometry for a knuckle. Glove and sleeve share the topology.
const axis=vec(),previousAxis=vec(),widthAxis=vec(),depthAxis=vec(),normal=vec(),point=vec(),transport=new T.Quaternion();
function updateRings(geom,sections,sides,cap){
 const pos=geom.getAttribute('position'),norm=geom.getAttribute('normal');
 for(let i=0;i<sections.length;i++){
   const {p,rx,rz}=sections[i],prev=sections[Math.max(0,i-1)],next=sections[Math.min(i+1,sections.length-1)];
   axis.subVectors(next.p,prev.p).normalize();
   if(i===0){
     const ref=Math.abs(axis.x)>.92?Z:RIGHT;
     widthAxis.copy(ref).addScaledVector(axis,-ref.dot(axis)).normalize();
   }else{
     // Transport the cross-section with the curve instead of choosing a
     // different fallback axis mid-sleeve during a steering movement.
     widthAxis.applyQuaternion(transport.setFromUnitVectors(previousAxis,axis));
     widthAxis.addScaledVector(axis,-widthAxis.dot(axis)).normalize();
   }
   previousAxis.copy(axis);
   depthAxis.crossVectors(widthAxis,axis).normalize();
   const span=Math.max(.001,prev.p.distanceTo(next.p));
   for(let j=0;j<sides;j++){
     const a=j/sides*TAU,c=Math.cos(a),s=Math.sin(a),k=i*sides+j;
     point.copy(p).addScaledVector(widthAxis,c*rx).addScaledVector(depthAxis,s*rz);
     normal.copy(widthAxis).multiplyScalar(c/rx).addScaledVector(depthAxis,s/rz).normalize();
     normal.addScaledVector(axis,-((next.rx-prev.rx)*c*c+(next.rz-prev.rz)*s*s)/span).normalize();
     pos.setXYZ(k,point.x,point.y,point.z);norm.setXYZ(k,normal.x,normal.y,normal.z);
   }
   if(cap&&(i===0||i===sections.length-1)){
     const k=sections.length*sides+(i===0?0:1);
     pos.setXYZ(k,p.x,p.y,p.z);norm.setXYZ(k,axis.x*(i===0?-1:1),axis.y*(i===0?-1:1),axis.z*(i===0?-1:1));
   }
 }
 pos.needsUpdate=true;norm.needsUpdate=true;
}
function ringGeometry(rows,sides,cap){
 const g=new T.BufferGeometry(),n=rows*sides+(cap?2:0);
 g.setIndex(ringsIndex(rows,sides,cap));
 for(const name of ['position','normal'])g.setAttribute(name,new T.BufferAttribute(new Float32Array(n*3),3));
 return g;
}
function form(list,sides=8){
 const g=ringGeometry(list.length,sides,true);
 updateRings(g,list.map(([x,y,z,rx,rz])=>({p:vec(x,y,z),rx,rz})),sides,true);
 return g;
}
function gloveGeometries(){
 if(gloveShape)return gloveShape;
 const core=[form([
   [0,-.046,0,.017,.013],[0,-.035,0,.021,.015],[0,-.020,0,.026,.018],
   [-.002,.000,-.002,.030,.020],[-.002,.022,-.005,.030,.019],[-.002,.034,-.008,.028,.016],
   [-.002,.042,-.011,.023,.011]
 ],12)];
 for(let i=0;i<4;i++){
   // Curl behind the rim: tips return toward the palm instead of
   // sitting straight inside the circle. Different digit lengths remain.
   const x=(i-1.5)*.0145-.002,shape=[-.002,.008,.006,0][i],r=[.0063,.0070,.0068,.0066][i];
   core.push(form([[x,.031,-.005,r,.0072],[x,.040,-.007,r,.0078],
     [x,.046+shape*.36,-.015,r,.0079],[x*.98,.045+shape*.28,-.028-shape*.26,r*.94,.0072],
     [x*.94,.039+shape*.22,-.040-shape*.26,r*.84,.0065],[x*.91,.031+shape*.19,-.046-shape*.17,r*.64,.0048],
     [x*.88,.027+shape*.15,-.048-shape*.20,r*.29,.0022]]));
 }
 core.push(form([[.018,-.015,.002,.009,.010],[.027,-.003,.003,.0098,.0108],
   [.036,.012,.002,.009,.0094],[.040,.024,-.006,.0074,.0080],
   [.038,.037,-.015,.0065,.0070],[.033,.043,-.020,.0030,.0044]],8));
 const panel=form([[0,-.018,.016,.009,.0018],[-.002,-.009,.019,.016,.0020],
   [-.003,.009,.018,.021,.0021],[-.003,.023,.014,.017,.0018],[-.003,.029,.012,.009,.0015]],9);
 const body=mergeGeometries(core);for(const g of core)g.dispose();
 gloveShape=[body,panel];return gloveShape;
}
// The elbow is narrower than the upper forearm; a close cuff rather than a
// constant-width tube brings out the anatomical taper without growing the mesh.
const sleeveRadii=[[.043,.035],[.040,.033],[.034,.029],[.030,.026],[.032,.026],
 [.034,.0265],[.029,.023],[.0235,.0187],[.022,.018],[.020,.0165],[.020,.016]];
const sleeveSides=10;
function makeArm(left){
 const root=new T.Group(),hand=new T.Group(),[body,detail]=gloveGeometries();
 hand.name='driver-glove';hand.add(new T.Mesh(body,leather),new T.Mesh(detail,panels));hand.scale.x=left?1:-1;
 const sections=sleeveRadii.map(([rx,rz])=>({p:vec(),rx,rz}));
 const fabric=ringGeometry(sections.length,sleeveSides,false),colors=new Float32Array(sections.length*sleeveSides*3);
 for(let i=0;i<sections.length;i++)for(let j=0;j<sleeveSides;j++){
   (i>=9?ribbing:cloth).toArray(colors,(i*sleeveSides+j)*3);
 }
 fabric.setAttribute('color',new T.BufferAttribute(colors,3));
 for(const key of ['position','normal'])fabric.getAttribute(key).setUsage(T.DynamicDrawUsage);
 const sleeve=new T.Mesh(fabric,sleeveMat);sleeve.name='driver-sleeve';
 sleeve.frustumCulled=false; // deformed every frame, with bounded cabin-space extents
 root.add(sleeve,hand);
 return {root,hand,sleeve,sections,wrist:vec(),elbow:vec(),shoulder:vec(),approach:vec(),
   grip:vec(),target:vec(),radial:vec(),y:vec(),x:vec(),z:vec(),rotation:new T.Quaternion(),reach:new T.Quaternion(),basis:new T.Matrix4()};
}
const forearmStations=[.20,.46,.74,.92,.99,1],sleeveHandle=vec();
function poseSleeve(arm){
 const {sections:s,shoulder,elbow,wrist,approach}=arm;
 s[0].p.copy(shoulder);s[1].p.copy(shoulder).lerp(elbow,.43);s[2].p.copy(shoulder).lerp(elbow,.79);
 s[3].p.copy(shoulder).lerp(elbow,.94);
 s[4].p.copy(elbow).multiplyScalar(.70).addScaledVector(s[2].p,.15).addScaledVector(approach,.15);
 // One curve from elbow to wrist, tangent to the glove at the cuff.
 const firstHandle=sleeveHandle.copy(elbow).lerp(wrist,.29);
 for(let i=0;i<forearmStations.length;i++){
   const t=forearmStations[i],u=1-t;
   s[i+5].p.copy(elbow).multiplyScalar(u*u*u)
    .addScaledVector(firstHandle,3*u*u*t).addScaledVector(approach,3*u*t*t).addScaledVector(wrist,t*t*t);
 }
 updateRings(arm.sleeve.geometry,s,sleeveSides,false);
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
 const wheelPlane=new T.Quaternion(),rotationZ=new T.Quaternion(),actualZ=new T.Quaternion();
 const wheelNormal=vec(),steerUp=vec(),gearTarget=vec(),brakeTarget=vec(),shiftA=vec(),shiftB=vec();
 const read={mode:'wheel',steering:0,grip:[[],[]],selectorReach:0,brakeReach:0,control:0,selector:0};

 function update(state,angle,dt,active=true){
   root.visible=active;
   const pose=action(state,dt,active);
   if(!active)return;
   angle=finite(angle);
   wheelPlane.copy(wheel.quaternion);
   // The driver feeds the rim through the palms at large steering angles.
   // Small inputs stay attached to the same point; near lock the upper wrist
   // remains beside the dial instead of turning over the top of the wheel.
   const run=Math.abs(angle),onset=.38,span=.30;
   // Pulling hand stays fixed on the rotating wheel. The guiding hand
   // initially moves with it, then feeds the rim back through its grip.
   const advance=run<=onset?run:onset+span*Math.tanh((run-onset)/span);
   const upperArc=Math.sign(angle)*(advance-.31*ease(clamp01((run-.77)/.75)));
   actualZ.setFromAxisAngle(Z,angle);
   wheelNormal.copy(Z).applyQuaternion(wheelPlane);
   steerUp.copy(UP).applyQuaternion(wheelPlane);
   brake.pivot.rotation.x=brake.switch?-.20*pose.brake:.29*clamp01(state.driftBlend);
   brakeTarget.copy(brake.start).applyQuaternion(brake.pivot.quaternion).add(brake.root.position);
   selector.pivot.rotation.x=-.14*Math.max(0,pose.gear-.56)/.44;
   gearTarget.copy(selector.start).applyQuaternion(selector.pivot.quaternion).add(selector.root.position);
   const leverHand=brake.left?left:right;
   for(const [arm,isLeft] of [[left,true],[right,false]]){
     const xdir=isLeft?-1:1,base=isLeft?Math.PI*.955:Math.PI*.045;
     const gripAngle=(isLeft?angle<0:angle>0)?upperArc:angle;
     rotationZ.setFromAxisAngle(Z,gripAngle);
     arm.radial.set(Math.cos(base),Math.sin(base),0).applyQuaternion(rotationZ).applyQuaternion(wheelPlane);
     arm.grip.copy(wheel.position).addScaledVector(arm.radial,radius+.016).addScaledVector(wheelNormal,.032);
     if(gripAngle!==angle){
       // The textured rim is not exactly planar. Retain the proven neutral
       // finger offset as the contact moves to another physical rim section.
       const t=base+gripAngle-angle,flatten=cfg.wheel==='e34-sport'?-.035*radius:0;
       shiftA.set(0,flatten*Math.sin(t),.003*Math.sin(2*t)).applyQuaternion(actualZ);
       shiftB.set(0,flatten*Math.sin(base),.003*Math.sin(2*base)).applyQuaternion(rotationZ);
       arm.grip.add(shiftA.sub(shiftB).applyQuaternion(wheelPlane));
     }
     arm.y.copy(arm.radial).negate();arm.z.copy(wheelNormal);
     arm.x.crossVectors(arm.y,arm.z).normalize();
     arm.rotation.setFromRotationMatrix(arm.basis.makeBasis(arm.x,arm.y,arm.z));
     const n=arm===leverHand&&pose.brake>0?pose.brake:arm===centerHand?pose.gear:0;
     const dest=pose.brake>0?brakeTarget:gearTarget;
     arm.target.copy(arm.grip).lerp(dest,n);
     arm.target.y+=Math.sin(Math.PI*n)*.044;
     if(n>0){
       arm.y.set(-xdir*.26,-.32,-1).normalize();
       arm.x.crossVectors(arm.y,steerUp).normalize();
       arm.z.crossVectors(arm.x,arm.y).normalize();
       arm.reach.setFromRotationMatrix(arm.basis.makeBasis(arm.x,arm.y,arm.z));
       arm.rotation.slerp(arm.reach,n);
     }
     arm.hand.position.copy(arm.target);arm.hand.quaternion.copy(arm.rotation);
     arm.wrist.set(...handWrist).applyQuaternion(arm.rotation).add(arm.target);
     arm.shoulder.set(cfg.driverX+xdir*.166,cfg.eyeY-.414,cfg.eyeZ+.082);
     // Keep the elbow below the gauges even when the grip passes over the rim.
     arm.elbow.copy(arm.shoulder).lerp(arm.wrist,.52);
     arm.elbow.x+=xdir*(.070+.018*Math.abs(gripAngle))*(1-n*.58);
     arm.elbow.y=Math.min(arm.elbow.y-.103,cfg.dashY-.15);
     arm.elbow.z-=.034;
     arm.approach.set(0,-.042,0).applyQuaternion(arm.rotation).add(arm.wrist);
     poseSleeve(arm);
   }
   read.mode=pose.mode;read.steering=angle;read.grip=[left.hand.position.toArray(),right.hand.position.toArray()];
   read.selectorReach=pose.gear;read.brakeReach=pose.brake;read.control=brake.pivot.rotation.x;read.selector=selector.pivot.rotation.x;
 }
 return {root,brake:brake.root,selector:selector.root,update,read};
}
