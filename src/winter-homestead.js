import * as T from 'three';
import {sampleRoad,terrainElevation} from './road.js';
import {vegetation} from './vegetation.js';
import {stopSite} from './route-stops.js';

const TILE=1,SITE=139,GATE_X=1.50;
const mix=(a,b,t)=>a+(b-a)*t;
const template=new T.BoxGeometry(1,1,1);
const unit=template.toNonIndexed(),boxPoints=unit.getAttribute('position'),boxNormals=unit.getAttribute('normal');
template.dispose();
const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.90});
mat.name='winter:homestead';mat.customProgramCacheKey=()=> 'north-drive-homestead-glass-1';
mat.onBeforeCompile=shader=>{
 shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute float ndWindow;\nvarying float vNdWindow;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvNdWindow=ndWindow;');
 shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying float vNdWindow;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(.69,.245,.051)*vNdWindow;');
};
const removable=new Set([...vegetation.spruce,...vegetation.birch,vegetation.spruceFar,vegetation.birchFar,vegetation.brush]);
const clearable=name=>['scenery:grass','scenery:scrub','scenery:rocks','scenery:deadwood'].includes(name);

export function winterHomesteadSite(index,road=sampleRoad){
 if(index!==TILE||stopSite(index,'winter'))return null;
 const h=road(SITE);
 return {index,s:SITE,side:1,offset:h.width*.5+9.4,yaw:h.heading-Math.PI*.418};
}
function clearing(group,pose){
 const inverse=pose.clone().invert(),instance=new T.Matrix4(),local=new T.Matrix4(),shade=new T.Color(),box=new T.Box3();
 const yard=new T.Box3(new T.Vector3(-4.7,-1.2,-3.15),new T.Vector3(4.7,6.1,4.85));
 for(const mesh of group.children){
   if(!mesh.isInstancedMesh||(!removable.has(mesh.geometry)&&!clearable(mesh.name)))continue;
   if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
   let kept=0;
   for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,instance);local.multiplyMatrices(inverse,instance);
     if(box.copy(mesh.geometry.boundingBox).applyMatrix4(local).intersectsBox(yard))continue;
     if(i!==kept){
       mesh.setMatrixAt(kept,instance);
       if(mesh.instanceColor){mesh.getColorAt(i,shade);mesh.setColorAt(kept,shade);}
     }
     kept++;
   }
   if(kept===mesh.count)continue;
   mesh.count=kept;mesh.instanceMatrix.needsUpdate=true;
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
   mesh.computeBoundingSphere();
 }
}
function builder(pose){
 const p=[],col=[],glow=[],ids=[],c=new T.Color(),v=new T.Vector3(),a=new T.Vector3(),scale=new T.Vector3();
 const local=new T.Matrix4(),m=new T.Matrix4(),r=new T.Euler(),q=new T.Quaternion();
 function world(x,y,z,hex,g=0,shade=1){
   p.push(x,y,z);c.setHex(hex).multiplyScalar(shade);col.push(c.r,c.g,c.b);glow.push(g);return p.length/3-1;
 }
 function vertex(x,y,z,hex,g=0){v.set(x,y,z).applyMatrix4(pose);return world(v.x,v.y,v.z,hex,g);}
 function triangle(points,hex){ids.push(...points.map(v=>vertex(...v,hex)));}
 function box(x,y,z,w,h,d,hex,{rx=0,ry=0,rz=0,g=0}={}){
   local.compose(a.set(x,y,z),q.setFromEuler(r.set(rx,ry,rz)),scale.set(w,h,d));m.multiplyMatrices(pose,local);
   for(let i=0;i<boxPoints.count;i++){
     v.fromBufferAttribute(boxPoints,i).applyMatrix4(m);
     ids.push(world(v.x,v.y,v.z,hex,g,.927+.07*boxNormals.getY(i)));
   }
 }
 function finish(){
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
   g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('ndWindow',new T.Float32BufferAttribute(glow,1));
   g.setIndex(ids);g.computeVertexNormals();g.computeBoundingSphere();return g;
 }
 return {box,triangle,world,ids,finish};
}
function house({box,triangle}){
 const timber=0x6d5544,ring=0x8c6b51,shadow=0x544235,roof=0x57595b,ec=0xcbd1ce;
 const cream=0xcdd1be,teal=0x789688,step=0x8a7863,stone=0x808982;
 box(0,-.17,0,6.34,.88,4.60,stone);
 box(0,.29,0,6.43,.17,4.67,shadow);
 box(0,1.58,0,6.22,2.52,4.48,timber);
 for(let j=0;j<10;j++){
   const y=.42+j*.244,c=[ring,0x80634d,0x88684f,timber][j%4];
   for(const z of [-2.25,2.25])box(0,y,z,6.26+(j%2)*.12,.218,.088,c);
   for(const x of [-3.12,3.12])box(x,y,0,.088,.218,4.51+(j%2)*.20,c);
 }
 for(const side of [-1,1]){
   triangle([[-3.23,2.82,side*2.255],[3.23,2.82,side*2.255],[0,4.34,side*2.255]],0x88674d);
   for(let j=0;j<8;j++){
     const x=-2.56+j*.73,h=Math.max(.08,1.43*(1-Math.abs(x)/3.12));
     box(x,2.865+h*.50,side*2.267,.046,h,.024,shadow);
   }
 }
 const run=3.48,rise=1.53,angle=Math.atan2(rise,run),panel=Math.hypot(run,rise)+.14;
 for(const sign of [-1,1]){
   const x=sign*run*.5,y=2.84+rise*.5,rz=-sign*angle;
   box(x,y,0,panel,.132,5.23,roof,{rz});
   box(x,y+.105,.015,panel-.05,.103,5.24,ec,{rz});
   for(let j=0;j<5;j++)box(sign*3.455,2.872, -2.05+j*.99,.178,.105,.94,0xb7c1bd,{rz});
 }
 box(-.83,4.33,-.80,.44,1.01,.44,0x72594b);
 box(-.83,4.87,-.80,.53,.105,.53,roof);box(-.83,4.934,-.80,.49,.044,.48,ec);
 function window(x,y,z,shade,ry=0){
   const add=(lx,ly,lz,w,h,d,c,g=0,rz=0)=>{
     const cos=Math.cos(ry),sin=Math.sin(ry);
     box(x+lx*cos+lz*sin,y+ly,z+lz*cos-lx*sin,w,h,d,c,{ry,rz,g});
   };
   add(0,0,.010,1.19,1.18,.094,teal);
   add(0,0,.065,.758,.838,.031,0x996c49,shade);
   for(const side of [-1,1]){
     add(side*.43,0,.087,.085,.991,.039,cream);
     add(side*.49,.533,.091,.171,.112,.049,cream,0,-side*.39);
     add(side*.43,-.50,.087,.121,.092,.044,cream);
   }
   add(0,0,.093,.041,.866,.040,cream);
   add(0,.038,.094,.788,.044,.038,cream);
   add(0,.479,.106,.994,.073,.064,cream);
   add(0,-.46,.11,1.04,.084,.093,cream);
   for(let j=-2;j<=2;j++)add(j*.173,.549+.023*(2-Math.abs(j)),.092,.077,.077,.035,cream,0,Math.PI*.25);
 }
 window(-1.88,1.64,2.31,.91);window(-.30,1.64,2.31,.58);
 window(-3.17,1.62,.49,.65,-Math.PI/2);
 box(GATE_X,1.27,2.312,.94,1.98,.094,teal);
 box(GATE_X,1.24,2.366,.685,1.83,.078,shadow);
 for(let j=-1;j<=1;j++)box(GATE_X+j*.202,1.24,2.412,.183,1.77,.028,timber);
 box(GATE_X+.22,1.31,2.432,.079,.03,.063,cream);
 for(const x of [GATE_X-.76,GATE_X+.76])box(x,1.39,3.42,.105,2.46,.109,step);
 box(GATE_X,2.61,3.33,1.84,.13,.12,teal);
 box(GATE_X,2.73,2.94,1.91,.121,1.55,roof,{rx:.23});
 box(GATE_X,2.826,2.94,1.87,.071,1.54,ec,{rx:.23});
 box(GATE_X,.13,3.33,1.51,.50,1.88,shadow);
 box(GATE_X,.351,3.30,1.61,.091,1.84,step);
 box(GATE_X,.20,4.084,1.43,.088,.48,step);
 box(GATE_X,.092,4.375,1.44,.085,.40,step);
 for(const [a,b] of [[-4.03,.22],[2.77,4.08]]){
   const n=Math.ceil((b-a)/.33);
   for(let j=0;j<=n;j++){
     const x=mix(a,b,j/n),h=.67+.09*Math.sin(j*2.57+a);
     box(x,h*.46,4.63,.118,h,.058,j%3===0?teal:0x87938b,{rz:.034*Math.sin(j*1.89)});
   }
   for(const y of [.23,.52])box((a+b)*.5,y,4.67,b-a+.10,.074,.065,step);
 }
 for(const x of [-4.16,.267,2.73,4.14]){
   box(x,.416,4.635,.135,.97,.135,shadow);box(x,.92,4.635,.166,.064,.159,ec);
 }
}
export function homesteadTrackPlan(site,pose,point,road=sampleRoad){
 const gate=new T.Vector3(GATE_X,0,4.67).applyMatrix4(pose);
 let e=site.s;
 for(let j=0;j<5;j++){
   const h=road(e),p=point(e,0,0,h);
   const progress=-(gate.x-p[0])*Math.sin(h.heading)-(gate.z-p[2])*Math.cos(h.heading);
   e+=progress*Math.cos(h.heading);
 }
 const h=road(e),p=point(e,0,0,h);
 const outer=(gate.x-p[0])*Math.cos(h.heading)-(gate.z-p[2])*Math.sin(h.heading);
 const end=e-6.2;
 return function track(t,lane=0,edge=0){
   const s=mix(e,end,t**1.46)+lane*.58+edge*.158,roadPart=road(s);
   const inner=roadPart.width*.5+.19;
   return {s,o:mix(outer,inner,t)};
 };
}
function driveway(g,site,pose,point,road,terrain,surfaces){
 const plan=homesteadTrackPlan(site,pose,point,road);
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),eye=new T.Vector3();
 const faces=surfaces.filter(o=>o?.isMesh);
 for(const face of faces)face.updateMatrixWorld(true);
 for(const lane of [-1,1]){
   let old=null;
   for(let j=0;j<=15;j++){
     const t=j/15,part=[];
     for(const edge of [-1,1]){
       const {s,o}=plan(t,lane,edge),h=road(s),p=point(s,o,terrain(s,o,h)-.018,h);
       eye.set(p[0],p[1]+4,p[2]);ray.set(eye,down);
       const picked=faces.length?ray.intersectObjects(faces,false)[0]:null;
       const y=(picked?.point.y??p[1])+.015;
       const shade=t>.81?0x9ca5a1:lane<0?0x868e8a:0x919a95;
       part.push(g.world(p[0],y,p[2],shade));
     }
     if(old)g.ids.push(old[0],old[1],part[1],old[0],part[1],part[0]);
     old=part;
   }
 }
}
export function addWinterHomestead({group,index,point,terrain=terrainElevation,road=sampleRoad,surfaces=[]}){
 const site=winterHomesteadSite(index,road);if(!site)return null;
 const h=road(site.s),p=point(site.s,site.offset,terrain(site.s,site.offset,h),h);
 const pose=new T.Matrix4().makeRotationY(site.yaw);pose.setPosition(...p);
 clearing(group,pose);
 const g=builder(pose);house(g);driveway(g,site,pose,point,road,terrain,surfaces);
 const stand=new T.Mesh(g.finish(),mat);
 stand.name='winter:homestead';stand.castShadow=false;stand.receiveShadow=true;
 group.add(stand);group.userData.winterHomestead=site;return stand;
}
