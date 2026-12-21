import * as T from 'three';
import {CHUNK} from './road.js';

// Paint is offset in depth, not mounted centimetres above the asphalt. Each
// strip follows precisely the same 2 m longitudinal grid as the road ribbon.
const material=new T.MeshStandardMaterial({color:0xd9d4c3,roughness:.94,side:T.DoubleSide,
 polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
export function createSummerRoadPaint(start,road,point){
 const pos=[],indices=[];
 function line(stations,lateral,width){
   const base=pos.length/3;
   for(const s of stations){
     const h=road(s),x=lateral(h);for(const d of [-width*.5,width*.5])pos.push(...point(s,x+d,.001,h));
   }
   for(let j=1;j<stations.length;j++){const a=base+(j-1)*2;indices.push(a,a+1,a+3,a,a+3,a+2);}
 }
 const span=Array.from({length:CHUNK/2+1},(_,i)=>start+i*2);
 for(const side of [-1,1])line(span,h=>side*(h.width*.5-.19),.098);
 for(let delta=0;delta<CHUNK;delta+=8){
   const s=start+delta;line([s+.70,s+2,s+3.30],()=>0,.112);
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
 const mesh=new T.Mesh(geo,material);mesh.name='summer:road-paint';mesh.receiveShadow=true;return mesh;
}
