import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {CHUNK,seeded} from './road.js';

// Most of the route stays quiet. One rural stop per ~kilometre, with the
// interval and the shelter's location on the shoulder independent of LOD.
export function stopSite(index,season){
 const winter=season!=='summer',region=Math.floor(index/16);
 const rng=seeded(Math.imul(region,17881)+(winter?2476:913));
 const chosen=region===0?0:region*16+3+Math.floor(rng()*9);
 if(index!==chosen)return null;
 return {s:index*CHUNK+(region===0?54:(rng()<.5?54:28)),verge:winter?3.85:4.15};
}
const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.89});
const forms=new Map();
function makeShelter(winter){
 const unit=new T.BoxGeometry(1,1,1),round=new T.CylinderGeometry(1,1,1,10);
 const parts=[],m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler();
 const v=new T.Vector3(),p=new T.Vector3(),c=new T.Color();
 const lay=(proto,xyz,scale,hex,rx=0,ry=0,rz=0)=>{
   const g=proto.toNonIndexed();g.deleteAttribute('uv');
   m.compose(p.set(...xyz),q.setFromEuler(e.set(rx,ry,rz)),v.set(...scale));g.applyMatrix4(m);
   const norms=g.getAttribute('normal'),rgb=new Float32Array(norms.count*3);c.setHex(hex);
   // Deliberately subtle lower-face occlusion, also visible on cheap profiles.
   for(let i=0;i<norms.count;i++){const shade=.89+.11*norms.getY(i);
     rgb[i*3]=c.r*shade;rgb[i*3+1]=c.g*shade;rgb[i*3+2]=c.b*shade;}
   g.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(g);
 };
 const box=(x,y,z,w,h,d,hex,rx=0,ry=0,rz=0)=>lay(unit,[x,y,z],[w,h,d],hex,rx,ry,rz);
 const wheel=(x,y,z,rad,depth,hex)=>lay(round,[x,y,z],[rad,depth,rad],hex,0,0,Math.PI/2);
 const framing=0x465958,green=0x648b83,darkTeal=0x486c67,cream=0xc4c5ab;
 const concrete=winter?0x9ca6a2:0xb0ada0,wood=0x967857;
 // Local +z is the opening toward the road, +x the upstream end. The
 // buried skirt meets uneven terrain; the floor is not a floating platform.
 box(0,-.045,.0,5.75,.41,2.50,concrete);
 if(winter){box(0,.162,.0,5.73,.018,2.48,0xc0caca);box(.10,.177,.47,4.35,.018,1.05,concrete);}
 // Back wall: muted painted boarding and a cream top band, under overhanging roof.
 box(0,1.16,-.79,4.24,2.02,.105,darkTeal);
 for(let i=0;i<13;i++)box(-1.95+i*.326,1.09,-.720,.311,1.83,.04,[green,0x699186,0x648c83,0x60877e][i%4]);
 box(0,2.049,-.714,4.23,.14,.037,cream);
 box(0,.41,-.680,4.15,.095,.044,darkTeal);
 for(let s of [-1,1]){
   box(s*2.08,1.34,-.76,.115,2.35,.16,framing);
   box(s*2.08,1.34,.69,.095,2.35,.095,framing);
   // Half-height side windbreak and open upper half, so the bench is visible.
   box(s*2.077,.676,-.065,.070,1.00,1.42,darkTeal);
   for(let j=0;j<4;j++)box(s*2.119,.61+j*.154,-.089,.035,.138,1.35,green);
   box(s*2.079,1.161,-.052,.114,.067,1.50,cream);
   box(s*2.08,2.388,-.038,.12,.12,1.70,framing);
 }
 box(0,2.38,.69,4.25,.126,.118,framing);
 const roof=0x566a6b;
 box(0,2.477,-.01,4.76,.112,2.13,roof,.055);
 box(0,2.43,1.045,4.78,.106,.064,green);
 if(winter)box(0,2.55,-.01,4.79,.060,2.15,0xdbe0de,.055);
 else for(let j=0;j<12;j++)box(-2.2+j*.4,2.541,-.01,.026,.018,2.12,0x6a7774,.055);
 // Bench: three wood slats on steel brackets, with a matching angled back.
 for(let s of [-1,1])box(s*1.41,.379,-.23,.093,.43,.455,framing);
 for(let z of [-.42,-.24,-.06])box(0,.596,z,3.54,.088,.148,wood);
 box(0,.925,-.487,3.48,.207,.070,wood,-.14);
 // Original enamel bus marker: a thin blue rectangular plate, warm white
 // field, dark bus with wheel and window cutouts. Both directions see a face.
 const sx=2.67,sz=.71;
 box(sx,1.51,sz,.059,3.10,.062,0x88928f);
 box(sx,2.82,sz,.065,.82,.62,0x365c82);
 for(const side of [-1,1]){
   const fx=sx+side*.038;
   box(fx,2.82,sz,.009,.505,.468,0xf0edda);
   box(fx+side*.008,2.824,sz,.012,.166,.326,0x303f40);
   for(let i=-1;i<=1;i++)box(fx+side*.016,2.847,sz+i*.089,.011,.059,.066,0xe1e7db);
   for(const z of [-.098,.097])wheel(fx+side*.013,2.726,sz+z,.036,.014,0x303f40);
 }
 const mesh=mergeGeometries(parts,false);parts.forEach(p=>p.dispose());unit.dispose();round.dispose();
 mesh.computeBoundingSphere();return mesh;
}

// Keep existing deterministic placement outside this tiny cleared footprint.
// Check actual transformed bounds, not only roots: branches and fence rails
// must not grow through the seat, platform or approach.
function clearPlatform(group,basis){
 const inverse=basis.clone().invert(),local=new T.Matrix4(),instance=new T.Matrix4();
 const bounds=new T.Box3(),color=new T.Color(),occupied=new T.Box3(
   new T.Vector3(-3.00,-.5,-1.34),new T.Vector3(3.00,3.39,3.96));
 for(const part of group.children){
   if(!part.isInstancedMesh)continue;
   if(!part.geometry.boundingBox)part.geometry.computeBoundingBox();
   let kept=0;
   for(let i=0;i<part.count;i++){
     part.getMatrixAt(i,instance);local.multiplyMatrices(inverse,instance);
     bounds.copy(part.geometry.boundingBox).applyMatrix4(local);
     if(bounds.intersectsBox(occupied))continue;
     if(kept!==i){
       part.setMatrixAt(kept,instance);
       if(part.instanceColor){part.getColorAt(i,color);part.setColorAt(kept,color);}
     }
     kept++;
   }
   if(kept!==part.count){
     part.count=kept;part.instanceMatrix.needsUpdate=true;
     if(part.instanceColor)part.instanceColor.needsUpdate=true;
     part.computeBoundingSphere();
   }
 }
}

export function addRouteStop({group,index,season,road,terrain,point}){
 const site=stopSite(index,season);if(!site)return null;
 const h=road(site.s),off=h.width*.5+site.verge;
 const loc=point(site.s,off,terrain(site.s,off),h),winter=season!=='summer';
 if(!forms.has(winter))forms.set(winter,makeShelter(winter));
 // Instanced even for a single stop: the tile disposes its own instance
 // buffers while the shared seasonal mesh remains reusable on the next visit.
 const stop=new T.InstancedMesh(forms.get(winter),mat,1);
 stop.name='scenery:bus-stop';const matrix=new T.Matrix4().makeRotationY(h.heading-Math.PI/2);
 matrix.setPosition(...loc);clearPlatform(group,matrix);stop.setMatrixAt(0,matrix);stop.computeBoundingSphere();
 stop.receiveShadow=true;group.add(stop);return stop;
}
