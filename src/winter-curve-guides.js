import * as T from 'three';
import {CHUNK,sampleRoad,terrainElevation} from './road.js';

const STEP=8,PEAK_WINDOW=152;
const stations=Object.freeze([-31,-12,8,26]);
const originalBox=new T.BoxGeometry(1,1,1);
const unit=originalBox.toNonIndexed(),boxPoints=unit.getAttribute('position');
originalBox.dispose();
const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.055,roughness:.65,side:T.DoubleSide});

// Signed change of the travelled heading per world metre, used only for placing signs.
export function measureWinterBend(s,road=sampleRoad){
 const h=road(s),a=road(s-7),b=road(s+7);
 return (a.heading-b.heading)/(14*Math.hypot(1,h.slope));
}

export function planWinterCurveGuides(index,road=sampleRoad){
 const start=index*CHUNK,end=start+CHUNK,out=[];
 const cache=new Map(),sample=s=>{
   if(!cache.has(s))cache.set(s,measureWinterBend(s,road));
   return cache.get(s);
 };
 // The sign stake, not the curve midpoint, determines its owning chunk.
 for(let s=Math.ceil((start-stations.at(-1))/STEP)*STEP;s<end-stations[0];s+=STEP){
   const k=sample(s),strength=Math.abs(k),turn=Math.sign(k),h=road(s);
   if(strength<.0044||(strength<.0053&&h.ice<.24&&Math.abs(h.grade)<.035))continue;
   if(turn*sample(s-24)<.0026||turn*sample(s+24)<.0026)continue;
   let peak=true;
   for(let delta=-PEAK_WINDOW;delta<=PEAK_WINDOW;delta+=STEP){
     if(delta===0)continue;
     const m=Math.abs(sample(s+delta));
     if(m>strength+1e-10||(Math.abs(m-strength)<=1e-10&&delta<0)){peak=false;break;}
   }
   if(!peak)continue;
   for(let n=0;n<stations.length;n++){
     const at=s+stations[n];if(at<start||at>=end)continue;
     const r=road(at),outside=-turn;
     out.push({s:at,peak:s,strength,turn,side:outside,offset:outside*(r.width*.5+1.68),
       width:n===0?1.27:.94,doubles:n===0,icy:h.ice>.55});
   }
 }
 return out;
}

export function chevronShape(turn){
 return [[-.59,.52],[-.12,.52],[.59,0],[-.12,-.52],[-.59,-.52],[.075,0]].map(([x,y])=>[x*Math.sign(turn),y]);
}

export function addWinterCurveGuides({group,index,point,road=sampleRoad,terrain=terrainElevation}){
 const plan=planWinterCurveGuides(index,road);if(!plan.length)return null;
 const pos=[],rgb=[],idx=[],col=new T.Color(),m=new T.Matrix4(),v=new T.Vector3(),q=new T.Quaternion(),Y=new T.Vector3(0,1,0);
 const xy=new T.Vector3(),scale=new T.Vector3(),P=new T.Vector3();
 const ash=0xbbc5c6,iron=0x667277,reflective=0xe0ded2,orange=0x9d3e2d;
 function put(x,hex){pos.push(x.x,x.y,x.z);col.setHex(hex);rgb.push(col.r,col.g,col.b);return pos.length/3-1;}
 for(const row of plan){
   const s=row.s,h=road(s),o=row.offset,at=point(s,o,terrain(s,o,h),h),approach=point(s-21,0,.4,road(s-21));
   const yaw=Math.atan2(approach[0]-at[0],approach[2]-at[2]);
   q.setFromAxisAngle(Y,yaw);P.set(...at);
   function box(x,y,z,w,h,d,hex){
     xy.set(x,y,z).applyQuaternion(q).add(P);
     m.compose(xy,q,scale.set(w,h,d));
     for(let j=0;j<boxPoints.count;j++){
       v.fromBufferAttribute(boxPoints,j).applyMatrix4(m);idx.push(put(v,hex));
     }
   }
   const w=row.width,y=1.38,hgt=.485;
   for(const x of (row.doubles?[-.385,.385]:[0])){
     box(x,.66,0,.066,1.34,.067,iron);
     box(x,.056,0,.117,.13,.115,ash);
   }
   box(0,y,0,w,hgt,.055,iron);
   box(0,y+hgt*.50,.001,w*.992,.019,.058,ash);
   for(const face of [-1,1]){
     box(0,y,face*.030,w-.05,hgt-.041,.012,reflective);
     const arrows=row.doubles?[-.285,.285]:[0],arrowWidth=row.doubles?.37:.55;
     for(const x of arrows){
       const slots=chevronShape(row.turn).map(([ux,uy])=>{
         v.set(x+ux*arrowWidth,y+uy*.349,face*.038).applyQuaternion(q).add(P);
         return put(v,row.icy?0xb64231:orange);
       });
       const [a,b,c,d,e,f]=slots;idx.push(a,b,c,a,c,f,f,c,d,f,d,e);
     }
   }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
 const mesh=new T.Mesh(g,metal);mesh.name='winter:curve-guides';mesh.castShadow=false;mesh.receiveShadow=true;
 group.add(mesh);group.userData.winterCurveGuides=plan;return mesh;
}
