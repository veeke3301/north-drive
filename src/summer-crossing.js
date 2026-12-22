import * as T from 'three';
import {CHUNK,seeded} from './road.js';
import {stopSite} from './route-stops.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const mod=(n,d)=>(n%d+d)%d;
const bankReach=98;

export function crossingSite(index,road){
 if(index!==4&&(index===0||mod(index,12)!==0||![0,24].includes(mod(index,30))))return null;
 if(stopSite(index,'summer'))return null;
 const rng=seeded(Math.imul(index,16651)+9173),s=index*CHUNK+39+rng()*2;
 return {index,s,level:road(s).y-1.26,half:4.7+rng()*.78,phase:rng()*Math.PI*2,skew:4.6+rng()*2.9};
}
function channel(c,o){
 const offset=o/bankReach;
 return [c.s+offset*c.skew+Math.sin(o*.044)*3.35+Math.sin(o*.072+c.phase)*1.16-Math.sin(c.phase)*1.16,
   c.half*(.89+.10*Math.cos(o*.053+c.phase))];
}
export function crossingChannel(c,s,o){
 if(!c||Math.abs(o)>=bankReach)return Infinity;
 const [center,width]=channel(c,o);return Math.abs(s-center)/width;
}
export function crossingTerrain(c,s,o,base,road,h=road(s)){
 const natural=base(s,o,h);
 const outside=Math.abs(o)-h.width*.5;
 if(outside<=.27||!c)return natural;
 const r=crossingChannel(c,s,o);if(r>=1.43)return natural;
 const rim=smooth((r-.66)/.46),floor=c.level-.64+.19*smooth(r/.75);
 const grade=mix(floor,c.level+.44,rim)-h.y;
 const blend=(1-smooth((r-1.09)/.34))*smooth((outside-.27)/1.13)*(1-smooth((Math.abs(o)-82)/16));
 return mix(natural,grade,blend);
}
export function crossingDriveHeight(c,s,o,base,road,h=road(s)){
 const y=crossingTerrain(c,s,o,base,road,h);
 if(!c||Math.abs(o)<=h.width*.5+.27||crossingChannel(c,s,o)>=1.13)return y;
 // The water is decorative. Preserve the existing road and traction.
 return Math.max(y,c.level-h.y+.018);
}
const riverMat=new T.MeshStandardMaterial({vertexColors:true,metalness:.065,roughness:.48,side:T.DoubleSide});
const bridgeMat=new T.MeshStandardMaterial({vertexColors:true,metalness:.14,roughness:.86,side:T.DoubleSide});
const unit=new T.BoxGeometry(1,1,1).toNonIndexed(),boxNormals=unit.getAttribute('normal'),boxPoints=unit.getAttribute('position');
const darkWater=new T.Color(0x456b6e),shallows=new T.Color(0x6a8c7c);
function addRiver(group,c,mobile,point,road){
 const n=mobile?25:39,bands=[-1.16,-.72,-.34,0,.34,.72,1.16],p=[],col=[],i=[],tint=new T.Color();
 for(let r=0;r<n;r++){
   const o=(r/(n-1)*2-1)*96,[s,w]=channel(c,o);
   const tip=1-.32*smooth((Math.abs(o)-84)/12);
   for(let j=0;j<bands.length;j++){
     const x=bands[j],v=s+x*w*tip,h=road(v);
     p.push(...point(v,o,c.level-h.y,h));
     tint.copy(darkWater).lerp(shallows,Math.min(.88,Math.abs(x)*.68))
       .multiplyScalar(.96+.04*Math.sin(o*.46+x*3.1)+.03*Math.sin(o*.83-x*11));
     col.push(tint.r,tint.g,tint.b);
     if(r&&j){const k=r*bands.length+j,z=k-bands.length;i.push(z-1,z,k,z-1,k,k-1);}
   }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 geo.setIndex(i);geo.computeVertexNormals();geo.computeBoundingSphere();
 const water=new T.Mesh(geo,riverMat);water.name='summer:stream';water.receiveShadow=true;group.add(water);return water;
}
function addBridge(group,c,point,road){
 const p=[],col=[],ix=[],paint=new T.Color(),up=new T.Vector3(0,1,0),m=new T.Matrix4(),q=new T.Quaternion();
 const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),sc=new T.Vector3();
 const cement=0x9ca093,oldSteel=0x7d8171,handline=0xa7a99a;
 const postBase=0x727866,dark=0x868a7d;
 function vertex(at,hex,f=1){p.push(...at);paint.setHex(hex).multiplyScalar(f);col.push(paint.r,paint.g,paint.b);return p.length/3-1;}
 function quad(a,b,c,d,hex){const u=vertex(a,hex),v=vertex(b,hex),x=vertex(c,hex),w=vertex(d,hex);ix.push(u,v,x,u,x,w);}
 function bar(from,to,sx,sz,hex){
   a.set(...from);b.set(...to);d.subVectors(b,a);sc.set(sx,d.length(),sz);
   q.setFromUnitVectors(up,d.normalize());m.compose(a.add(b).multiplyScalar(.5),q,sc);
   for(let j=0;j<boxPoints.count;j++){
     v.fromBufferAttribute(boxPoints,j).applyMatrix4(m);
     ix.push(vertex(v.toArray(),hex,.91+.085*boxNormals.getY(j)));
   }
 }
 const first=c.s-9.6,last=c.s+9.6,span=c.half+2.25;
 for(const side of [-1,1]){
   const at=(s,d,y)=>{const h=road(s);return point(s,side*(h.width*.5+d),y,h);};
   for(let j=0;j<8;j++){
     const s=c.s-span+2*span*j/8,t=c.s-span+2*span*(j+1)/8;
     quad(at(s,0,.007),at(t,0,.007),at(t,.46,.007),at(s,.46,.007),cement);
     quad(at(s,.46,.007),at(t,.46,.007),at(t,.46,-.59),at(s,.46,-.59),dark);
     quad(at(s,.46,-.59),at(t,.46,-.59),at(t,0,-.59),at(s,0,-.59),dark);
   }
   for(let i=0;i<7;i++){
     const s=mix(first,last,i/6);
     bar(at(s,.43,-.21),at(s,.43,.11),.154,.158,postBase);
     bar(at(s,.43,.01),at(s,.43,.86),.082,.088,oldSteel);
     if(i){
       const prev=mix(first,last,(i-1)/6);
       bar(at(prev,.43,.83),at(s,.43,.83),.105,.111,handline);
       bar(at(prev,.43,.37),at(s,.43,.37),.064,.072,oldSteel);
     }
   }
 }
 // The central waterway is open between the bank abutments.
 for(const sign of [-1,1]){
   const s=c.s+sign*(c.half+1.24),h=road(s),edge=h.width*.5+1.05;
   const head=-.19,foot=c.level-h.y-.27;
   const z=offset=>point(s,offset,head,h),ground=offset=>point(s,offset,foot,h);
   quad(z(-edge),z(edge),ground(edge),ground(-edge),dark);
   const t=s+sign*.74,k=road(t);
   const join=offset=>point(t,offset,-.23,k);
   quad(z(-edge),z(edge),join(edge),join(-edge),cement);
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setIndex(ix);geo.computeVertexNormals();geo.computeBoundingSphere();
 const bridge=new T.Mesh(geo,bridgeMat);bridge.name='summer:concrete-bridge';bridge.receiveShadow=true;group.add(bridge);return bridge;
}
export function addSummerCrossing({group,crossing,mobile,point,road}){
 if(!crossing)return null;
 const water=addRiver(group,crossing,mobile,point,road),bridge=addBridge(group,crossing,point,road);
 group.userData.summerCrossing=crossing;return {water,bridge};
}
