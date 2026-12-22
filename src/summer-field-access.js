import * as T from 'three';
import {CHUNK} from './road.js';

const TILE=16,OPEN=.58;
const cols=[-1,-.82,-.60,-.33,0,.33,.60,.82,1];
const earth=[0x8e836c,0x89765a,0x79664c,0x907b5f,0x8a795b,0x967f63,0x7d694c,0x8b795f,0x8f826b];
const template=new T.BoxGeometry(1,1,1);
const unit=template.toNonIndexed(),boxPoints=unit.getAttribute('position'),boxNormals=unit.getAttribute('normal');
template.dispose();
const material=new T.MeshStandardMaterial({vertexColors:true,alphaHash:true,side:T.DoubleSide,roughness:.92});
material.name='summer:field-access';
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

export function fieldAccessSite(index,field){
 return index===TILE&&field?.s===1352&&field.side===-1?{index,side:field.side}:null;
}
export function fieldAccessPoint(site,t,edge,road){
 const a=site.index*CHUNK+9+44*t+1.6*Math.sin(t*Math.PI)*(1-t),h=road(a);
 const ds=44+1.6*(Math.PI*Math.cos(t*Math.PI)*(1-t)-Math.sin(t*Math.PI));
 const dd=20.6*Math.max(0,t)**.29,norm=Math.hypot(ds,dd),w=(1.68-.24*t)*edge;
 const s=a-w*dd/norm,k=road(s);
 return {s,o:site.side*Math.max(k.width*.5+.075,h.width*.5+.24+15.97*t**1.29+w*ds/norm)};
}

function clearLine(group,poses,vegetation){
 const relevant=new Set(vegetation),natural=name=>['scenery:grass','scenery:scrub','scenery:rocks','scenery:deadwood'].includes(name);
 const m=new T.Matrix4(),v=new T.Vector3(),shade=new T.Color();
 for(const a of group.children){
   if(!a.isInstancedMesh||(!relevant.has(a.geometry)&&!natural(a.name)))continue;
   let keep=0;
   for(let i=0;i<a.count;i++){
     a.getMatrixAt(i,m);v.setFromMatrixPosition(m);
     if(poses.some(([x,,z],j)=>j>1&&Math.hypot(x-v.x,z-v.z)<1.92))continue;
     if(keep!==i){
       a.setMatrixAt(keep,m);
       if(a.instanceColor){a.getColorAt(i,shade);a.setColorAt(keep,shade);}
     }
     keep++;
   }
   if(keep!==a.count){
     a.count=keep;a.instanceMatrix.needsUpdate=true;
     if(a.instanceColor)a.instanceColor.needsUpdate=true;
     a.computeBoundingSphere();
   }
 }
}

export function addSummerFieldAccess({group,index,field,road,terrain,point,surfaces=[],vegetation=[]}){
 const site=fieldAccessSite(index,field);if(!site)return null;
 const pos=[],rgb=[],idx=[],tint=new T.Color(),origin=new T.Vector3(),down=new T.Vector3(0,-1,0);
 const ray=new T.Raycaster(),g=surfaces.filter(o=>o?.isMesh);
 const unitY=new T.Vector3(0,1,0),v=new T.Vector3(),center=new T.Vector3(),sz=new T.Vector3();
 const m=new T.Matrix4(),q=new T.Quaternion(),pose=new T.Matrix4(),work=new T.Matrix4();
 for(const groundMesh of g)groundMesh.updateMatrixWorld(true);
 function place(t,edge){
   const {s,o}=fieldAccessPoint(site,t,edge,road),h=road(s);
   const p=point(s,o,terrain(s,o,h)-.018,h);
   origin.set(p[0],p[1]+4,p[2]);ray.set(origin,down);
   const ground=g.length?ray.intersectObjects(g,false)[0]:null;
   p[1]=(ground?.point.y??p[1])+.015;return p;
 }
 function vertex(p,color,alpha=1,shade=1){
   tint.setHex(color).multiplyScalar(shade);
   pos.push(...p);rgb.push(tint.r,tint.g,tint.b,alpha);return pos.length/3-1;
 }
 const steps=27,poses=[];
 for(let r=0;r<=steps;r++){
   const t=r/steps;poses.push(place(t,0));
   for(let i=0;i<cols.length;i++){
     const edge=cols[i],fade=(1-smooth((Math.abs(edge)-.68)/.32))*smooth(t/.075)*(1-smooth((t-.895)/.105));
     const k=vertex(place(t,edge),earth[i],fade,.95+.12*Math.sin(r*2.7+i*.44));
     if(r&&i){const prev=k-cols.length;idx.push(prev-1,prev,k,prev-1,k,k-1);}
   }
 }
 clearLine(group,poses,vegetation);
 const base=place(OPEN,0),before=place(OPEN-.046,0),after=place(OPEN+.046,0);
 pose.makeRotationY(Math.atan2(after[0]-before[0],after[2]-before[2])).setPosition(...base);
 function box(x,y,z,w,h,d,color,yaw=0){
   q.setFromAxisAngle(unitY,yaw);work.compose(center.set(x,y,z),q,sz.set(w,h,d));m.multiplyMatrices(pose,work);
   for(let i=0;i<boxPoints.count;i++){
     v.fromBufferAttribute(boxPoints,i).applyMatrix4(m);
     idx.push(vertex(v.toArray(),color,1,.92+.078*boxNormals.getY(i)));
   }
 }
 const stone=0x9a9d8b,capped=0xb3b4a1,bark=0x73664e,rail=0x8d7a5a,split=0xa98c68;
 for(const x of [-1.77,1.77]){
   box(x,.49,0,.178,1.37,.185,stone);box(x,1.163,0,.203,.074,.193,capped);
 }
 // The open wooden leaf sits outside the narrow path. This is scenery.
 const spin=1.36,x=-1.795+Math.cos(spin)*.72,z=-Math.sin(spin)*.72;
 for(const y of [.29,.63,.94])box(x,y,z,1.48,.094,.069,rail,spin);
 for(const t of [.05,1.42])box(-1.795+Math.cos(spin)*t,.62,-Math.sin(spin)*t,.071,.82,.078,split,spin);
 box(-1.80,.72,-.035,.166,.076,.114,0x515750);
 for(const s of [-1,1]){
   box(s*2.64,.42,.24,.122,1.00,.142,bark);
   for(const y of [.37,.74])box(s*2.19,y,.12,.95,.092,.071,rail,-s*.24);
   box(s*2.64,.946,.24,.15,.062,.157,split);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,4));
 geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();
 const mesh=new T.Mesh(geo,material);mesh.name='summer:field-access';mesh.castShadow=false;mesh.receiveShadow=true;
 group.add(mesh);group.userData.summerFieldAccess=site;return mesh;
}
