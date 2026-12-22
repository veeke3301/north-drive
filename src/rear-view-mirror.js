import * as T from 'three';
import {windshieldAperture} from './windshield-film.js';

export const MIRROR_HZ=6;
export const MIRROR_FAR=65;
const MOUNTS=Object.freeze({
 e34:Object.freeze({x:-.032,z:-.243,drop:.113,width:.218}),
 jzx100:Object.freeze({x:.026,z:-.235,drop:.110,width:.218}),
});
const FRAME_TIME=1/MIRROR_HZ;

export function mirrorMount(vehicle,cfg){
 const fit=MOUNTS[vehicle];
 if(!Object.hasOwn(MOUNTS,vehicle)||!cfg)return null;
 const center=new T.Vector3(fit.x,cfg.roofY-fit.drop,fit.z),height=fit.width/3.5;
 const eye=new T.Vector3(cfg.driverX,cfg.eyeY,cfg.eyeZ);
 // Adjust the mirror as a real driver would: its normal bisects the rays
 // toward the nominal eye and toward the center of the trailing road.
 const normal=eye.sub(center).normalize().add(new T.Vector3(0,-.045,1).normalize()).normalize();
 const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),normal);
 // The plate and housing are inside the existing windshield aperture; the
 // short stem attaches near center on the cabin side of the glass itself.
 const {lower,upper}=windshieldAperture(cfg),anchorY=center.y+height/2+.012;
 const anchorZ=T.MathUtils.lerp(lower.z,upper.z,(anchorY-lower.y)/(upper.y-lower.y))+.007;
 return {center,rotation,width:fit.width,height,anchor:new T.Vector3(0,anchorY,anchorZ)};
}

export function reflectionVolume(x,y,depth,width,height){
 if(!Number.isFinite(depth)||depth<=.075)return null;
 // The virtual camera points toward the rear. Its right basis is the
 // negative of the mirror's local +X, reversed once in the glass UV below.
 const near=depth*.995,k=near/depth;
 return {left:(x-width/2)*k,right:(x+width/2)*k,top:(-y+height/2)*k,bottom:(-y-height/2)*k,near};
}

function rounded(width,height,radius){
 const x=-width/2,y=-height/2,w=width,h=height,r=radius,path=new T.Shape();
 path.moveTo(x+r,y);path.lineTo(x+w-r,y);path.quadraticCurveTo(x+w,y,x+w,y+r);
 path.lineTo(x+w,y+h-r);path.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
 path.lineTo(x+r,y+h);path.quadraticCurveTo(x,y+h,x,y+h-r);
 path.lineTo(x,y+r);path.quadraticCurveTo(x,y,x+r,y);return path;
}
function makeAssembly(fit,texture){
 const group=new T.Group(),panel=new T.Group();
 group.name='interior-central-rear-view';group.visible=false;
 panel.position.copy(fit.center);panel.quaternion.copy(fit.rotation);group.add(panel);
 const shellMat=new T.MeshStandardMaterial({color:0x1c252d,roughness:.72,metalness:.13});
 const shell=new T.Mesh(new T.ExtrudeGeometry(rounded(fit.width+.022,fit.height+.014,.013),
   {depth:.015,bevelEnabled:false,curveSegments:5}),shellMat);
 shell.position.z=-.017;panel.add(shell);
 const top=fit.center.clone().add(new T.Vector3(0,fit.height*.40,-.010).applyQuaternion(fit.rotation));
 const stemDir=fit.anchor.clone().sub(top);
 const stem=new T.Mesh(new T.CylinderGeometry(.010,.012,stemDir.length(),8),shellMat);
 stem.position.copy(top).addScaledVector(stemDir,.5);
 stem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),stemDir.normalize());group.add(stem);
 const glassGeo=new T.ShapeGeometry(rounded(fit.width,fit.height,.009),6);
 const points=glassGeo.attributes.position,uv=glassGeo.attributes.uv;
 for(let i=0;i<points.count;i++)uv.setXY(i,.5-points.getX(i)/fit.width,.5+points.getY(i)/fit.height);
 const glassMat=new T.MeshBasicMaterial({map:texture,color:0xe5edf5});
 const glass=new T.Mesh(glassGeo,glassMat);glass.name='central-mirror-glass';panel.add(glass);
 function dispose(){
   group.removeFromParent();
   for(const mesh of [stem,shell,glass])mesh.geometry.dispose();
   shellMat.dispose();glassMat.dispose();
 }
 return {group,panel,dispose};
}

export function makeRearViewMirror(renderer,scene,mobile,sky=null){
 const width=mobile?160:224,height=mobile?46:64;
 const center=new T.Vector3(),rotation=new T.Quaternion(),right=new T.Vector3(),up=new T.Vector3(),normal=new T.Vector3(),
   eye=new T.Vector3(),relative=new T.Vector3(),look=new T.Vector3(),projected=new T.Vector3(),skyPos=new T.Vector3(),skyScale=new T.Vector3();
 const skyRadius=sky?.geometry?.parameters?.radius;
 let target=null,assembly=null,viewerRear=null,owner=null,vehicle=null,mount=null,
   rendered=0,lastAt=-Infinity,failed=false,drawCalls=0,triangles=0,ndc=null;
 function release(){
   assembly?.dispose();target?.dispose();
   assembly=target=viewerRear=owner=vehicle=mount=null;ndc=null;drawCalls=triangles=0;
 }
 function reset(){release();failed=false;}
 function update({enabled,drive,cabin,id,cfg,viewer,elapsed}){
   if(!enabled||!cabin?.visible||viewer.aspect<1.30||!Object.hasOwn(MOUNTS,id)){
     if(target)release();
     return;
   }
   if((owner&&owner!==cabin)||(vehicle&&vehicle!==id))release();
   if(!drive||failed||elapsed-lastAt+1e-8<FRAME_TIME)return;
   if(!target){
     mount=mirrorMount(id,cfg);if(!mount)return;
     target=new T.WebGLRenderTarget(width,height,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,
       colorSpace:T.LinearSRGBColorSpace,depthBuffer:true,stencilBuffer:false,generateMipmaps:false,samples:0});
     assembly=makeAssembly(mount,target.texture);viewerRear=new T.PerspectiveCamera();
     cabin.add(assembly.group);owner=cabin;vehicle=id;
   }
   assembly.panel.getWorldPosition(center);assembly.panel.getWorldQuaternion(rotation);
   right.set(1,0,0).applyQuaternion(rotation);up.set(0,1,0).applyQuaternion(rotation);normal.set(0,0,1).applyQuaternion(rotation);
   relative.copy(viewer.getWorldPosition(eye)).sub(center);
   const depth=relative.dot(normal),box=reflectionVolume(relative.dot(right),relative.dot(up),depth,mount.width,mount.height);
   if(!box){assembly.group.visible=false;return;}
   viewerRear.position.copy(eye).addScaledVector(normal,-2*depth);
   viewerRear.up.copy(up);look.copy(viewerRear.position).add(normal);viewerRear.lookAt(look);viewerRear.updateMatrixWorld();
   viewerRear.near=box.near;viewerRear.far=MIRROR_FAR;
   viewerRear.projectionMatrix.makePerspective(box.left,box.right,box.top,box.bottom,box.near,MIRROR_FAR);
   viewerRear.projectionMatrixInverse.copy(viewerRear.projectionMatrix).invert();
   viewer.updateMatrixWorld();
   projected.copy(center).project(viewer);ndc=[projected.x,projected.y];
   const oldTarget=renderer.getRenderTarget(),cube=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel(),
     shadowAuto=renderer.shadowMap.autoUpdate,shadowDirty=renderer.shadowMap.needsUpdate,cabinVisible=cabin.visible;
   lastAt=elapsed;
   try{
     cabin.visible=false; // glass, trim and hands cannot be sampled by their own mirror
     renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
     if(skyRadius>0){
       // Reuse the same directional sky shader; the visual dome has no
       // depth writes and only needs to fit inside the short rear frustum.
       skyPos.copy(sky.position);skyScale.copy(sky.scale);
       sky.position.copy(viewerRear.position);sky.scale.setScalar(MIRROR_FAR*.88/skyRadius);
     }
     renderer.setRenderTarget(target);renderer.render(scene,viewerRear);
     drawCalls=renderer.info.render.calls;triangles=renderer.info.render.triangles;
     rendered++;assembly.group.visible=true;
   }catch{
     failed=true;
   }finally{
     cabin.visible=cabinVisible;
     if(skyRadius>0){sky.position.copy(skyPos);sky.scale.copy(skyScale);}
     renderer.shadowMap.autoUpdate=shadowAuto;renderer.shadowMap.needsUpdate=shadowDirty;
     renderer.setRenderTarget(oldTarget,cube,mip);
   }
   if(failed)release();
 }
 function diagnostics(){
   return {active:Boolean(assembly?.group.visible),vehicle,size:target?[target.width,target.height]:null,
     rendered,drawCalls,triangles,ndc,failed};
 }
 return {update,release,reset,diagnostics};
}
